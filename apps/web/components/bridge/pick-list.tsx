"use client";

import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { t } from "../../lib/i18n";

/**
 * The list a picker on the send screen opens: a sheet from the bottom on phones, a popover under
 * its button from 720px. The network tiles and the coin picker both open this one, so they look
 * and behave the same. Styles: `.net-list` in app/globals.css.
 */

export const Chevron = () => (
  <svg viewBox="0 0 16 16" className="chev" aria-hidden="true">
    <path
      d="M4 6l4 4 4-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Tick = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
    <path
      d="M5 12.5l4.5 4.5L19 7.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const isWide = () => matchMedia("(min-width: 720px)").matches;

interface Anchor {
  el: HTMLElement;
  /** Which edge of the button the popover lines up with. */
  align: "left" | "right";
}

/** Opens, places and closes a `PickDialog`. */
export function usePickList({
  width = 320,
  room = 360,
  search,
  onClosed,
}: {
  /** The popover's width, in px. */
  width?: number;
  /** The height to leave for it under the button, in px; the page scrolls up to make it. */
  room?: number;
  /** The list's search field, focused on opening where that brings up no on-screen keyboard. */
  search?: RefObject<HTMLInputElement | null>;
  onClosed?: () => void;
} = {}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const anchor = useRef<Anchor | null>(null);
  const [pop, setPop] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const place = useCallback(() => {
    const d = dialog.current;
    const a = anchor.current;
    if (!d || !a) return;
    const wide = isWide();
    setPop(wide);
    if (!wide) {
      d.removeAttribute("style");
      return;
    }
    let r = a.el.getBoundingClientRect();
    const short = room - (innerHeight - r.bottom - 18);
    if (short > 0) {
      scrollBy({ top: Math.min(short, r.top - 90), behavior: "instant" });
      r = a.el.getBoundingClientRect();
    }
    const left = Math.max(
      12,
      Math.min(
        a.align === "left" ? r.left : r.right - width,
        document.documentElement.clientWidth - width - 12,
      ),
    );
    Object.assign(d.style, {
      width: `${width}px`,
      top: `${r.bottom + 6 + scrollY}px`,
      left: `${left + scrollX}px`,
      maxHeight: `${Math.max(240, innerHeight - r.bottom - 18)}px`,
    });
  }, [room, width]);

  const open = (el: HTMLElement, align: Anchor["align"]) => {
    const d = dialog.current;
    if (!d) return;
    anchor.current = { el, align };
    setIsOpen(true);
    if (!d.open) d.showModal();
    place();
    // No keyboard popping up over the list on a phone until the search field is tapped.
    if (search?.current && isWide()) search.current.focus({ preventScroll: true });
    else d.focus({ preventScroll: true });
  };
  const close = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    if (!isOpen) return;
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [isOpen, place]);

  const closed = () => {
    setIsOpen(false);
    anchor.current?.el.focus({ preventScroll: true });
    onClosed?.();
  };

  return { dialog, pop, isOpen, open, close, closed, search };
}

export function PickDialog({
  list,
  title,
  short = false,
  onEnter,
  children,
}: {
  list: ReturnType<typeof usePickList>;
  title: string;
  /** A handful of rows: on a phone the sheet is only as tall as they are. */
  short?: boolean;
  /** Enter pressed in the search field. */
  onEnter?: (rows: HTMLButtonElement[]) => void;
  children: ReactNode;
}) {
  const { dialog, search, close } = list;

  // Arrows move through the list; up from the first row goes back to the search, if there is one.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    const rows = [...(dialog.current?.querySelectorAll<HTMLButtonElement>("[data-pick]") ?? [])];
    const i = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Enter" && search?.current && e.target === search.current) {
      e.preventDefault();
      onEnter?.(rows);
      return;
    }
    const to =
      e.key === "ArrowDown"
        ? rows[Math.min(i + 1, rows.length - 1)]
        : e.key === "ArrowUp"
          ? i > 0
            ? rows[i - 1]
            : search?.current
          : null;
    if (to) {
      e.preventDefault();
      to.focus();
    }
  };

  // A tap that starts and ends outside the list closes it.
  const downOutside = useRef(false);
  const outside = (e: React.PointerEvent | React.MouseEvent) => {
    const d = dialog.current;
    if (!d || e.target !== d) return false;
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialog}
      className={`net-list${list.pop ? " pop" : ""}${short ? " short" : ""}`}
      aria-label={title}
      tabIndex={-1}
      onClose={list.closed}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        downOutside.current = outside(e);
      }}
      onClick={(e) => {
        if (downOutside.current && outside(e)) close();
      }}
    >
      <div className="net-head flex items-center justify-between px-2 pb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button
          type="button"
          onClick={close}
          className="min-h-10 rounded-full border border-line bg-field px-4 text-sm font-medium hover:bg-line"
        >
          {t("send.close")}
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** One row of the list: a logo, a name with a small line under it, and a tick on the chosen one. */
export function PickRow({
  id,
  chosen,
  logo,
  name,
  note,
  aside,
  onPick,
}: {
  id: string;
  chosen: boolean;
  logo: ReactNode;
  name: string;
  note?: string | undefined;
  aside?: ReactNode;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        data-pick={id}
        aria-current={chosen ? "true" : undefined}
        onClick={onPick}
        className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-2.5 py-1.5 text-left hover:bg-field ${chosen ? "border-accent bg-field" : "border-transparent"}`}
      >
        {logo}
        <span className="min-w-0 flex-1 font-medium leading-tight">
          {name}
          {note && <small className="block text-xs font-medium text-ink2">{note}</small>}
        </span>
        {aside}
        <span className="w-4 flex-none text-accent">{chosen && <Tick />}</span>
      </button>
    </li>
  );
}
