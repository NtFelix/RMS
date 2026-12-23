"use client"

import * as React from "react"
import * as SheetPrimitive from "@radix-ui/react-dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { ChevronsRight } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const Sheet = SheetPrimitive.Root

const SheetTrigger = SheetPrimitive.Trigger

const SheetClose = SheetPrimitive.Close

const SheetPortal = SheetPrimitive.Portal

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay
    className={cn(
      // Gleicher Takt wie das Panel (siehe sheetVariants), sonst ist das Overlay weg, bevor das Panel draußen ist
      "fixed inset-0 z-50 bg-black/50 ease-smooth data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-[400ms] data-[state=closed]:duration-[260ms]",
      className
    )}
    {...props}
    ref={ref}
  />
))
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName

// Öffnen: zügiger Start, weiches Abbremsen (--ease-smooth, wie Drawer auf iOS); Schließen kürzer, damit es nicht nachhängt.
// Bewusst ohne `transition`: Eine Transform-Transition würde mit der Slide-Animation konkurrieren.
const sheetVariants = cva(
  "fixed z-50 gap-4 bg-background p-6 shadow-lg ease-smooth data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-[400ms] data-[state=closed]:duration-[260ms] focus:outline-none",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top-full data-[state=open]:slide-in-from-top-full",
        bottom:
          "inset-x-0 bottom-0 border-t data-[state=closed]:slide-out-to-bottom-full data-[state=open]:slide-in-from-bottom-full",
        left: "inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left-full data-[state=open]:slide-in-from-left-full sm:max-w-sm",
        right:
          "inset-y-0 right-0 h-full w-3/4  border-l data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-right-full sm:max-w-sm",
      },
    },
    defaultVariants: {
      side: "right",
    },
  }
)

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  isDirty?: boolean
  onAttemptClose?: () => void
}

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(({ side = "right", className, children, isDirty, onAttemptClose, onCloseAutoFocus, ...props }, ref) => {
  const handleInteraction = (
    event: Parameters<NonNullable<React.ComponentProps<typeof SheetPrimitive.Content>['onInteractOutside']>>[0]
  ) => {
    if (!event) return;

    // Check if the interaction is with a combobox or popover element
    const target = event.target as Element;

    if (target?.closest('[data-radix-popover-content]') ||
      target?.closest('[data-radix-popper-content-wrapper]') ||
      target?.hasAttribute('cmdk-input') ||
      target?.hasAttribute('cmdk-item') ||
      target?.hasAttribute('cmdk-list') ||
      target?.closest('[role="combobox"]') ||
      target?.closest('[role="option"]') ||
      target?.closest('[role="listbox"]') ||
      target?.closest('[data-dialog-ignore-interaction]') ||
      target?.closest('[data-combobox-dropdown]') ||
      target?.hasAttribute('data-combobox-input')) {
      return;
    }

    if (isDirty && onAttemptClose) {
      event.preventDefault();
      onAttemptClose();
    } else if (props.onInteractOutside) {
      props.onInteractOutside(event);
    }
  };

  const handleCloseButtonClick = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (isDirty && onAttemptClose) {
      event.preventDefault();
      onAttemptClose();
    }
  }

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={ref}
        className={cn(sheetVariants({ side }), className)}
        data-sheet-content="true"
        onInteractOutside={handleInteraction}
        onEscapeKeyDown={(e) => {
          if (isDirty && onAttemptClose) {
            e.preventDefault();
            onAttemptClose();
          }
        }}
        onOpenAutoFocus={(e) => {
          // Prevent auto focus to allow combobox inputs to work
          e.preventDefault();
        }}
        onCloseAutoFocus={(e) => {
          if (onCloseAutoFocus) {
            onCloseAutoFocus(e);
          }
          // Safeguard: Radix DismissableLayer / react-remove-scroll can leak pointer-events: none
          // or data-scroll-locked on document.body when opened from menus or when focus restore fails.
          if (typeof document !== "undefined") {
            setTimeout(() => {
              // Never strip locks that belong to another dialog/sheet that is still open.
              if (document.querySelector('[role="dialog"][data-state="open"]')) return;
              if (document.body.style.pointerEvents === "none") {
                document.body.style.pointerEvents = "";
              }
              if (document.body.hasAttribute("data-scroll-locked")) {
                document.body.removeAttribute("data-scroll-locked");
              }
            }, 0);
          }
        }}
        onFocusOutside={(e) => {
          // Always prevent Radix Dialog from re-trapping focus.
          // This allows focus to move to Popover portal content (e.g. combobox search input)
          // which renders outside the Dialog's DOM tree.
          // The sheet remains visually modal via the overlay; close button and Escape still work.
          e.preventDefault()
        }}
        {...props}
      >
        {children}
        <SheetPrimitive.Close asChild onClick={handleCloseButtonClick}>
          <Button variant="ghost" size="icon" className="absolute left-4 top-4 rounded-lg opacity-50 hover:opacity-100 hover:bg-hover-bg cursor-pointer h-8 w-8 active:scale-[0.995]">
            <ChevronsRight className="h-5 w-5" />
            <span className="sr-only">Schließen</span>
          </Button>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  )
})
SheetContent.displayName = SheetPrimitive.Content.displayName

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-2 text-center sm:text-left",
      className
    )}
    {...props}
  />
)
SheetHeader.displayName = "SheetHeader"

const SheetFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
      className
    )}
    {...props}
  />
)
SheetFooter.displayName = "SheetFooter"

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold text-foreground", className)}
    {...props}
  />
))
SheetTitle.displayName = SheetPrimitive.Title.displayName

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
SheetDescription.displayName = SheetPrimitive.Description.displayName

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
