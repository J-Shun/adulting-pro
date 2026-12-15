import { SirenIcon } from "lucide-react";

/**
 * At the top of every handbook page (UI spec 4.4). The numbers are plain
 * text on purpose: a call button is easy to hit by mistake in a hurry. The
 * handbook layout also turns off phone number detection.
 */
export function SafetyNotice() {
  return (
    <section
      aria-label="安全提示"
      className="flex gap-3 rounded-xl border-2 border-destructive/40 bg-destructive/5 p-4 text-lg leading-relaxed"
    >
      <SirenIcon
        aria-hidden
        className="mt-1 size-6 shrink-0 text-destructive"
      />
      <p>
        遇到危險或有人受傷時，先確保自身安全，並撥打 <strong>119</strong>
        （消防／救護）或 <strong>110</strong>（警察）。
      </p>
    </section>
  );
}
