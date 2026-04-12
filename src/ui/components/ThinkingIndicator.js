import React, { useEffect, useState } from "react";
import { Text } from "ink";

const h = React.createElement;

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const TICK_MS = 100;

/**
 * Braille spinner while waiting for the LLM; clears frame index when inactive.
 *
 * @param {{ active: boolean }} props
 */
export function ThinkingIndicator({ active }) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!active) {
      setFrame(0);
      return undefined;
    }
    const id = setInterval(() => {
      setFrame((n) => (n + 1) % FRAMES.length);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [active]);

  if (!active) return null;
  return h(Text, { color: "green" }, `${FRAMES[frame]} `);
}
