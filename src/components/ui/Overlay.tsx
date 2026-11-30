import clsx from "clsx";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "./useFocusTrap";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** "anchor": no built-in placement; position it with `style` (e.g. a panel dropping from a header icon). */
  side?: "right" | "left" | "center" | "anchor";
  style?: CSSProperties;
  footer?: ReactNode;
  className?: string;
  hideTitle?: boolean;
}

/** Accessible drawer / modal: role=dialog, aria-modal, focus trap, Escape + backdrop close. */
export function Overlay({ open, onClose, title, children, side = "center", footer, className, hideTitle, style }: Props) {
  const reduce = useReducedMotion();
  const ref = useFocusTrap<HTMLDivElement>(open, onClose);
  const offset =
    side === "right" ? { x: "100%" } : side === "left" ? { x: "-100%" } : side === "anchor" ? { y: -8, opacity: 0 } : { y: 24, opacity: 0 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <m.div
            className="absolute inset-0 bg-ink/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden
          />
          <m.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            style={style}
            initial={reduce ? { opacity: 0 } : offset}
            animate={reduce ? { opacity: 1 } : { x: 0, y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : offset}
            transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
            className={clsx(
              "absolute flex flex-col bg-white shadow-lift focus:outline-none",
              side === "right" && "inset-y-0 right-0 w-full max-w-md",
              side === "left" && "inset-y-0 left-0 w-[88%] max-w-sm",
              // Centred with inset + auto margins, not translate: framer-motion writes an inline
              // `transform` for its y animation, which would override Tailwind's translate classes.
              side === "center" && "inset-3 m-auto h-fit max-h-[90vh] rounded-xl2 sm:w-full sm:max-w-lg",
              side === "anchor" && "max-h-[80vh] rounded-xl2",
              className,
            )}
          >
            <div className={clsx("flex items-center justify-between gap-4 border-b border-line px-5 py-3", hideTitle && "sr-only")}>
              <h2 className="font-display text-xl font-medium">{title}</h2>
              <button type="button" onClick={onClose} className="btn-ghost -mr-2 h-11 w-11 px-0" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
            {footer && <div className="border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
