/** Why a resident's personal details are removed (shared by screens and server). */
export const removalReasons = ["request", "keeping_period"] as const;
export type RemovalReason = (typeof removalReasons)[number];
