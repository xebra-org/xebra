#!/usr/bin/env bash
#
# Batched payouts out of Arc TESTNET with no new contract: one transaction from an ordinary wallet
# (an EOA) calls Arc's Multicall3From, which approves the deployed XebraCctpWrapper and calls its
# bridge() once per recipient, keeping the wallet as msg.sender. Also wraps bridge() in Arc's Memo
# contract. What a run proved is written up in docs/arc-batched-payouts.md.
#
# Testnet only: it refuses to run against any chain id but 5042002.
#
# Usage:
#   SENDER=0x… SIMULATE=1 scripts/test-arc-batch-testnet.sh
#       eth_call and gas estimates only. No key, nothing sent. SENDER must hold 3 testnet USDC.
#   PRIVATE_KEY_FILE=… scripts/test-arc-batch-testnet.sh
#       real testnet transactions, about 6 USDC plus a few cents of gas (faucet.circle.com).
#     STEPS    which to send, default "revert batch memo memobatch"
#                revert     3 payouts, the third unfunded: must undo all three (costs gas only)
#                batch      3 payouts in one transaction: Base, OP and Arbitrum Sepolia (3 USDC)
#                memo       one bridge() inside Memo.memo (1 USDC)
#                memobatch  one transaction, 2 payouts, each with its own memo (2 USDC)
#
# Requires cast, curl and python3.

set -euo pipefail
export PATH="$HOME/.foundry/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
RPC="${ARC_RPC_URL:-https://rpc.testnet.arc.io}"
IRIS="https://iris-api-sandbox.circle.com"
USDC=0x3600000000000000000000000000000000000000
# https://docs.arc.io/arc/references/contract-addresses.md, "Transaction extensions".
MULTICALL3FROM=0x522fAf9A91c41c443c66765030741e4AaCe147D0
MEMO=0x5294E9927c3306DcBaDb03fe70b92e01cCede505
WRAPPER="${WRAPPER:-$(python3 -c "import json;print(json.load(open('$REPO_ROOT/deployments/testnet.json'))['arcWrapper']['address'])")}"
MESSENGER="$(python3 -c "import json;print(json.load(open('$REPO_ROOT/deployments/testnet.json'))['arcWrapper']['tokenMessenger'])")"
AMOUNT=1000000
ZERO32=0x0000000000000000000000000000000000000000000000000000000000000000
BRIDGE_SIG='bridge((uint256,uint32,bytes32,uint256,uint32,bytes32,uint256,uint64))'
AGG_SIG='aggregate3((address,bool,bytes)[])'
STEPS="${STEPS:-revert batch memo memobatch}"
SIMULATE="${SIMULATE:-}"

die() { echo "FAIL: $*" >&2; exit 1; }

# Public endpoints drop requests; every read is retried before it counts as an answer.
retry() {
  local out
  for _ in 1 2 3 4 5 6; do
    out="$("$@" 2>/dev/null)" && [ -n "$out" ] && { echo "$out"; return 0; }
    sleep 3
  done
  return 1
}
read_u() { retry cast call "$@" --rpc-url "$RPC" | awk '{print $1}'; }

# Testnet USDC on each destination, as in scripts/test-arc-wrapper-testnet.sh.
dest() {
  case "$1" in
    base)     DOMAIN=6; DRPC=https://sepolia.base.org;               DUSDC=0x036CbD53842c5426634e7929541eC2318f3dCF7e ;;
    optimism) DOMAIN=2; DRPC=https://sepolia.optimism.io;            DUSDC=0x5fd84259d66Cd46123540766Be93DFE6D43130D7 ;;
    arbitrum) DOMAIN=3; DRPC=https://sepolia-rollup.arbitrum.io/rpc; DUSDC=0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d ;;
    *) die "unknown destination $1" ;;
  esac
}

chain_id="$(retry cast chain-id --rpc-url "$RPC")" || die "could not reach $RPC"
[ "$chain_id" = 5042002 ] || die "$RPC is chain $chain_id, not Arc testnet (5042002)"

if [ -n "$SIMULATE" ]; then
  SENDER="${SENDER:?SIMULATE needs SENDER, an Arc testnet address holding 3 USDC}"
else
  KEY="$(cat "${PRIVATE_KEY_FILE:?set PRIVATE_KEY_FILE, a funded Arc testnet key, or SIMULATE=1}")"
  SENDER="$(cast wallet address --private-key "$KEY")"
fi

for c in "$MULTICALL3FROM" "$MEMO" "$WRAPPER"; do
  [ "$(retry cast code "$c" --rpc-url "$RPC")" != 0x ] || die "no code at $c"
done
echo "sender      $SENDER, holding $(read_u "$USDC" 'balanceOf(address)(uint256)' "$SENDER") USDC units"
echo "wrapper     $WRAPPER"

# ---------------------------------------------------------------------------------------------------
# Building the calls
# ---------------------------------------------------------------------------------------------------

declare -A MAX_FEE FEE
for name in base optimism arbitrum; do
  dest "$name"
  MAX_FEE[$name]="$(retry curl -sf -m 20 "$IRIS/v2/burn/USDC/fees/26/$DOMAIN?forward=true" \
    | python3 -c 'import json,sys; print(next(r["forwardFee"]["high"] for r in json.load(sys.stdin) if r["finalityThreshold"] == 2000))')"
  FEE[$name]="$(retry cast call "$WRAPPER" 'quote(uint256,uint32,uint256,uint32,bool)((uint256,uint256,uint256,uint256,uint256,bool))' \
    "$AMOUNT" "$DOMAIN" "${MAX_FEE[$name]}" 2000 false --rpc-url "$RPC" | tr -d '()' | cut -d, -f2 | awk '{print $1}')"
  echo "quote       $name: send $AMOUNT, Circle takes up to ${MAX_FEE[$name]}, total fee ${FEE[$name]}"
done

# bridge <domain> <recipient> <maxFee> <fee>
bridge() {
  cast calldata "$BRIDGE_SIG" \
    "($AMOUNT,$1,$(cast abi-encode 'f(address)' "$2"),$3,2000,$ZERO32,$4,$(($(date +%s) + 900)))"
}
approve() { cast calldata 'approve(address,uint256)' "$WRAPPER" "$1"; }
memo() { cast calldata 'memo(address,bytes,bytes32,bytes)' "$WRAPPER" "$1" "$(cast keccak "$2")" "$(cast from-utf8 "$2")"; }
fresh() { cast wallet new --json | python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["address"])'; }
# call3 <target> <calldata> [allowFailure]
call3() { echo "($1,${3:-false},$2)"; }
join() { local IFS=,; echo "[$*]"; }

# Fills RECIPIENTS and BRIDGES for the destinations named.
payouts() {
  NAMES=("$@"); RECIPIENTS=(); BRIDGES=()
  local name
  for name in "${NAMES[@]}"; do
    dest "$name"
    RECIPIENTS+=("$(fresh)")
    BRIDGES+=("$(bridge "$DOMAIN" "${RECIPIENTS[-1]}" "${MAX_FEE[$name]}" "${FEE[$name]}")")
  done
}

# ---------------------------------------------------------------------------------------------------
# Simulation
# ---------------------------------------------------------------------------------------------------

sim() { cast call "$1" "$2" "${@:3}" --from "$SENDER" --rpc-url "$RPC" 2>&1; }

expect_ok() {
  local label="$1" out; shift
  out="$(sim "$@")" || die "$label: expected to succeed, got: $out"
  echo "eth_call    $label: succeeds"
}
expect_revert() {
  local label="$1" needle="$2" out; shift 2
  if out="$(sim "$@")"; then die "$label: expected a revert, it succeeded: $out"; fi
  case "$out" in
    *"$needle"*) echo "eth_call    $label: reverts ($needle)" ;;
    *) die "$label: reverted for another reason: $out" ;;
  esac
}

payouts base optimism arbitrum
GOOD="$(join "$(call3 "$USDC" "$(approve $((3 * AMOUNT)))")" \
  "$(call3 "$WRAPPER" "${BRIDGES[0]}")" "$(call3 "$WRAPPER" "${BRIDGES[1]}")" "$(call3 "$WRAPPER" "${BRIDGES[2]}")")"
# Approves only two payouts' worth, so the third fails after the first two have run.
SHORT="$(join "$(call3 "$USDC" "$(approve $((2 * AMOUNT)))")" \
  "$(call3 "$WRAPPER" "${BRIDGES[0]}")" "$(call3 "$WRAPPER" "${BRIDGES[1]}")" "$(call3 "$WRAPPER" "${BRIDGES[2]}")")"
LENIENT="$(join "$(call3 "$USDC" "$(approve $((2 * AMOUNT)))")" \
  "$(call3 "$WRAPPER" "${BRIDGES[0]}" true)" "$(call3 "$WRAPPER" "${BRIDGES[1]}" true)" "$(call3 "$WRAPPER" "${BRIDGES[2]}" true)")"
# Domain 0 (Ethereum) is not on the wrapper's list: DomainNotAllowed().
BAD="$(join "$(call3 "$USDC" "$(approve $((2 * AMOUNT)))")" "$(call3 "$WRAPPER" "${BRIDGES[0]}")" \
  "$(call3 "$WRAPPER" "$(bridge 0 "${RECIPIENTS[1]}" "${MAX_FEE[base]}" "${FEE[base]}")")")"

expect_ok     "approve + 3 bridge()" "$MULTICALL3FROM" "$AGG_SIG" "$GOOD"
expect_revert "third payout unfunded" "exceeds allowance" "$MULTICALL3FROM" "$AGG_SIG" "$SHORT"
expect_revert "second payout to an unlisted domain" "$(cast sig 'DomainNotAllowed()')" "$MULTICALL3FROM" "$AGG_SIG" "$BAD"
expect_ok     "same, unfunded third, with allowFailure=true (NOT all or nothing)" "$MULTICALL3FROM" "$AGG_SIG" "$LENIENT"

MEMOS2="$(join "$(call3 "$USDC" "$(approve $((2 * AMOUNT)))")" \
  "$(call3 "$MEMO" "$(memo "${BRIDGES[0]}" invoice-1)")" "$(call3 "$MEMO" "$(memo "${BRIDGES[1]}" invoice-2)")")"
expect_ok     "approve + 2 memo-wrapped bridge()" "$MULTICALL3FROM" "$AGG_SIG" "$MEMOS2"
expect_revert "memo-wrapped bridge() without an approval" "$(cast sig 'MemoFailed(bytes)')" \
  "$MEMO" 'memo(address,bytes,bytes32,bytes)' "$WRAPPER" "${BRIDGES[0]}" "$(cast keccak x)" 0x78

gas="$(retry cast estimate "$MULTICALL3FROM" "$AGG_SIG" "$GOOD" --from "$SENDER" --rpc-url "$RPC")"
echo "estimate    approve + 3 bridge(): $gas gas"

if [ -n "$SIMULATE" ]; then echo "SIMULATED ONLY: nothing was sent"; exit 0; fi

# ---------------------------------------------------------------------------------------------------
# Real transactions
# ---------------------------------------------------------------------------------------------------

# send <to> <signature> [args…] [--gas-limit n]: sets TX and RECEIPT (a file), whatever the outcome.
RECEIPT="$(mktemp)"
trap 'rm -f "$RECEIPT"' EXIT
send() {
  TX="$(cast send "$@" --async --private-key "$KEY" --rpc-url "$RPC")"
  for _ in $(seq 1 30); do
    cast receipt "$TX" --json --rpc-url "$RPC" >"$RECEIPT" 2>/dev/null && return 0
    sleep 2
  done
  die "no receipt for $TX"
}

field() { python3 -c "import json,sys; d=json.load(open('$RECEIPT')); print($1)"; }

snapshot() {
  SEQ="$(read_u "$WRAPPER" 'seq()(uint64)')"
  ACCRUED="$(read_u "$WRAPPER" 'accruedFees()(uint256)')"
}

# The sender's native balance (18 decimals; the same money as the ERC-20 view) must have moved by
# exactly <usdc units> plus this transaction's gas.
check_spent() {
  python3 - "$SENDER" "$1" "$RECEIPT" "$RPC" <<'PY'
import json, subprocess, sys, time
sender, units, receipt, rpc = sys.argv[1], int(sys.argv[2]), json.load(open(sys.argv[3])), sys.argv[4]
block = int(receipt["blockNumber"], 16)
def balance(b):
    for _ in range(6):
        r = subprocess.run(["cast", "balance", sender, "--block", str(b), "--rpc-url", rpc], capture_output=True, text=True)
        if r.returncode == 0:
            return int(r.stdout.split()[0])
        time.sleep(3)
    sys.exit("FAIL: could not read the balance")
spent = balance(block - 1) - balance(block)
gas = int(receipt["gasUsed"], 16) * int(receipt["effectiveGasPrice"], 16)
if spent != units * 10**12 + gas:
    sys.exit(f"FAIL: spent {spent}, expected {units * 10**12} + {gas} gas")
print(f"spent       {units} USDC units plus {gas / 10**18:.6f} USDC gas ({int(receipt['gasUsed'], 16)} gas)")
PY
}

# Every payout left an event naming the wallet itself as the user, in order, to its own recipient.
check_events() {
  python3 - "$RECEIPT" "$WRAPPER" "$SENDER" "$(cast sig-event 'BridgeInitiated(bytes32,uint64,address,uint32,bytes32,uint256,uint256,uint256,uint256,uint256,uint32,bytes32)')" "$@" <<'PY'
import json, sys
receipt, wrapper, sender, topic = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], sys.argv[4]
want = [a.split(":") for a in sys.argv[5:]]  # domain:recipient
events = [l for l in receipt["logs"] if l["address"].lower() == wrapper.lower() and l["topics"][0] == topic]
if len(events) != len(want):
    sys.exit(f"FAIL: {len(events)} BridgeInitiated events, expected {len(want)}")
for event, (domain, recipient) in zip(events, want):
    words = [event["data"][2:][i : i + 64] for i in range(0, len(event["data"]) - 2, 64)]
    user = "0x" + event["topics"][3][-40:]
    if user.lower() != sender.lower():
        sys.exit(f"FAIL: the wrapper saw {user} as the sender, not {sender}")
    if int(words[0], 16) != int(domain) or words[1][-40:].lower() != recipient[2:].lower():
        sys.exit(f"FAIL: event is for domain {int(words[0], 16)} recipient {words[1][-40:]}")
print(f"events      {len(events)} BridgeInitiated, each with user = the sending wallet")
PY
}

check_clean() {
  [ "$(read_u "$USDC" 'allowance(address,address)(uint256)' "$SENDER" "$WRAPPER")" = 0 ] \
    || die "an allowance from the sender to the wrapper is left over"
  [ "$(read_u "$USDC" 'allowance(address,address)(uint256)' "$WRAPPER" "$MESSENGER")" = 0 ] \
    || die "the wrapper left an allowance to Circle"
  [ "$(read_u "$USDC" 'balanceOf(address)(uint256)' "$WRAPPER")" = "$(read_u "$WRAPPER" 'accruedFees()(uint256)')" ] \
    || die "the wrapper holds something other than its fees"
  echo "left over   no allowance, and the wrapper holds only its fees"
}

# after_payouts <number of payouts>: seq and accrued fees moved by those payouts alone.
check_counters() {
  local before_seq=$SEQ before_accrued=$ACCRUED take=0 i
  for ((i = 0; i < $1; i++)); do take=$((take + FEE[${NAMES[$i]}] - MAX_FEE[${NAMES[$i]}])); done
  snapshot
  [ $((SEQ - before_seq)) = "$1" ] || die "seq moved by $((SEQ - before_seq)), expected $1"
  [ $((ACCRUED - before_accrued)) = "$take" ] || die "accrued moved by $((ACCRUED - before_accrued)), expected $take"
  echo "counters    seq +$1, accrued fees +$take"
}

wants() {
  local i
  for i in "${!NAMES[@]}"; do dest "${NAMES[$i]}"; echo "$DOMAIN:${RECIPIENTS[$i]}"; done
}

# Circle must hold one message per payout under the one transaction hash, and each fresh recipient
# must end up with amount - fee.
check_delivered() {
  local count got i name expect start pending
  start=$(date +%s)
  for _ in $(seq 1 120); do
    count="$(curl -s -m 20 "$IRIS/v2/messages/26?transactionHash=$TX" \
      | python3 -c 'import json,sys; print(len(json.load(sys.stdin).get("messages", [])))' 2>/dev/null || echo 0)"
    pending=0
    for i in "${!NAMES[@]}"; do
      name=${NAMES[$i]}; dest "$name"
      got="$(retry cast call "$DUSDC" 'balanceOf(address)(uint256)' "${RECIPIENTS[$i]}" --rpc-url "$DRPC" | awk '{print $1}' || echo 0)"
      [ "$got" = $((AMOUNT - FEE[$name])) ] || pending=1
    done
    [ "$pending" = 0 ] && [ "$count" = "${#NAMES[@]}" ] && break
    sleep 15
  done
  [ "$count" = "${#NAMES[@]}" ] || die "Circle lists $count messages for $TX, expected ${#NAMES[@]}"
  echo "circle      $count messages under the one transaction"
  for i in "${!NAMES[@]}"; do
    name=${NAMES[$i]}; dest "$name"; expect=$((AMOUNT - FEE[$name]))
    got="$(retry cast call "$DUSDC" 'balanceOf(address)(uint256)' "${RECIPIENTS[$i]}" --rpc-url "$DRPC" | awk '{print $1}')"
    [ "$got" = "$expect" ] || die "$name recipient ${RECIPIENTS[$i]} holds $got, expected $expect"
    echo "delivered   $name ${RECIPIENTS[$i]} holds $got (after at most $(($(date +%s) - start))s)"
  done
}

# Memo(sender, target, callDataHash, memoId, memo, memoIndex), one per wrapped call, in order.
check_memos() {
  local args=() i
  for ((i = 0; i < ${#BRIDGES[@]}; i++)); do args+=("$(cast keccak "${BRIDGES[$i]}"):$(cast keccak "invoice-$((i + 1))")"); done
  python3 - "$RECEIPT" "$MEMO" "$SENDER" "$WRAPPER" "$(cast sig-event 'Memo(address,address,bytes32,bytes32,bytes,uint256)')" "${args[@]}" <<'PY'
import json, sys
receipt, memo, sender, wrapper, topic = json.load(open(sys.argv[1])), *sys.argv[2:6]
want = [a.split(":") for a in sys.argv[6:]]  # callDataHash:memoId
events = [l for l in receipt["logs"] if l["address"].lower() == memo.lower() and l["topics"][0] == topic]
if len(events) != len(want):
    sys.exit(f"FAIL: {len(events)} Memo events, expected {len(want)}")
for event, (call_hash, memo_id) in zip(events, want):
    got_sender, got_target = "0x" + event["topics"][1][-40:], "0x" + event["topics"][2][-40:]
    if got_sender.lower() != sender.lower() or got_target.lower() != wrapper.lower():
        sys.exit(f"FAIL: Memo says sender {got_sender}, target {got_target}")
    if "0x" + event["data"][2:66] != call_hash or event["topics"][3] != memo_id:
        sys.exit("FAIL: Memo's call data hash or id is not the payout's")
print(f"memos       {len(events)} Memo events, sender = the wallet, each tied to its bridge() call data")
PY
}

for step in $STEPS; do
  echo; echo "== $step"
  case "$step" in
    revert)
      payouts base optimism arbitrum
      CALLS="$(join "$(call3 "$USDC" "$(approve $((2 * AMOUNT)))")" \
        "$(call3 "$WRAPPER" "${BRIDGES[0]}")" "$(call3 "$WRAPPER" "${BRIDGES[1]}")" "$(call3 "$WRAPPER" "${BRIDGES[2]}")")"
      snapshot; before_seq=$SEQ; before_accrued=$ACCRUED
      # An explicit gas limit skips the estimate, so the failing transaction is really mined.
      send "$MULTICALL3FROM" "$AGG_SIG" "$CALLS" --gas-limit 1000000
      echo "tx          $TX"
      [ "$(field 'd["status"]')" = 0x0 ] || die "the short batch did not revert"
      [ "$(field 'len(d["logs"])')" = 0 ] || die "a reverted transaction left logs"
      check_spent 0
      snapshot
      [ "$SEQ" = "$before_seq" ] && [ "$ACCRUED" = "$before_accrued" ] || die "the wrapper's counters moved"
      echo "undone      reverted: no transfer, no fee, no events; seq and accrued unchanged"
      check_clean
      ;;
    batch)
      payouts base optimism arbitrum
      CALLS="$(join "$(call3 "$USDC" "$(approve $((3 * AMOUNT)))")" \
        "$(call3 "$WRAPPER" "${BRIDGES[0]}")" "$(call3 "$WRAPPER" "${BRIDGES[1]}")" "$(call3 "$WRAPPER" "${BRIDGES[2]}")")"
      snapshot
      send "$MULTICALL3FROM" "$AGG_SIG" "$CALLS"
      echo "tx          $TX"
      [ "$(field 'd["status"]')" = 0x1 ] || die "the batch reverted"
      check_spent $((3 * AMOUNT))
      mapfile -t W < <(wants); check_events "${W[@]}"
      check_counters 3
      check_clean
      check_delivered
      ;;
    memo)
      payouts base
      send "$USDC" 'approve(address,uint256)' "$WRAPPER" "$AMOUNT"
      echo "approve tx  $TX"
      [ "$(field 'd["status"]')" = 0x1 ] || die "the approval reverted"
      snapshot
      send "$MEMO" 'memo(address,bytes,bytes32,bytes)' "$WRAPPER" "${BRIDGES[0]}" "$(cast keccak invoice-1)" "$(cast from-utf8 invoice-1)"
      echo "tx          $TX"
      [ "$(field 'd["status"]')" = 0x1 ] || die "the memo-wrapped bridge() reverted"
      check_spent "$AMOUNT"
      mapfile -t W < <(wants); check_events "${W[@]}"
      check_memos
      check_counters 1
      check_clean
      check_delivered
      ;;
    memobatch)
      payouts base optimism
      CALLS="$(join "$(call3 "$USDC" "$(approve $((2 * AMOUNT)))")" \
        "$(call3 "$MEMO" "$(memo "${BRIDGES[0]}" invoice-1)")" "$(call3 "$MEMO" "$(memo "${BRIDGES[1]}" invoice-2)")")"
      snapshot
      send "$MULTICALL3FROM" "$AGG_SIG" "$CALLS"
      echo "tx          $TX"
      [ "$(field 'd["status"]')" = 0x1 ] || die "the memo batch reverted"
      check_spent $((2 * AMOUNT))
      mapfile -t W < <(wants); check_events "${W[@]}"
      check_memos
      check_counters 2
      check_clean
      check_delivered
      ;;
    *) die "unknown step $step" ;;
  esac
  echo "PASS $step"
done
