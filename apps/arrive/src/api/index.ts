import { createDeposits } from "./deposits.js";
import { createHandler } from "./http.js";
import { live } from "./live.js";

export default createHandler(createDeposits(live));
