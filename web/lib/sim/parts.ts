/** Things that can be wired to the simulated board. */
export type PartKind = "led" | "buzzer" | "button" | "sensor";

export interface Part {
  kind: PartKind;
  /** Arduino pin number; analog pins are 14 to 19. */
  pin: number;
  label: string;
}

export const MAX_LABEL = 20;

export const PART_KINDS: Record<PartKind, { label: string; about: string; pins: number[] }> = {
  led: { label: "LED", about: "Lights when its pin is HIGH", pins: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] },
  buzzer: { label: "Buzzer", about: "Sounds with tone()", pins: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  button: { label: "Button", about: "Connects its pin to ground while held. Use INPUT_PULLUP", pins: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  sensor: { label: "Sensor", about: "A dial that gives analogRead() 0 to 1023", pins: [14, 15, 16, 17, 18, 19] },
};

export const pinName = (pin: number) => (pin >= 14 ? `A${pin - 14}` : String(pin));
