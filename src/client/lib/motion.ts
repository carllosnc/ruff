import type { Transition } from "motion/react";

export const snappySpring: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 36,
  mass: 0.8,
};

export const gentleSpring: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export const popSpring: Transition = {
  type: "spring",
  stiffness: 580,
  damping: 28,
};

export const fastEase: Transition = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1],
};
