# NMES rehab unit: schematic rev 0.1

**Preliminary. Not for fabrication or for use on a person.** No qualified safety engineer has reviewed it, and no medical standard (for example IEC 60601) is claimed.

## Open it

Open `nmes_unit.kicad_pro`. The files were written in KiCad 7 format; KiCad 10 opens them and converts on save. After opening, run Inspect > Electrical Rules Checker. KiCad 10 may add library-mismatch warnings that KiCad 7 does not show.

| Page | File | Content |
|---|---|---|
| 1 | nmes_unit.kicad_sch | Top level and the pad/charger socket J1 |
| 2 | power.kicad_sch | Charger (BQ24074), 3.3 V (TPS63001), battery |
| 3 | mcu.kicad_sch | ESP32-S3, sensors, LED, buzzer, vibration |
| 4 | safety.kicad_sch | STM32G071, watchdog, Stop button, arm latch |
| 5 | hv_supply.kicad_sch | 140 V flyback and series disconnect |
| 6, 7 | stim_channel.kicad_sch | Channels A and B (one drawing used twice) |

`nmes_unit_schematic.pdf` is a printout of all pages. `nmes.kicad_sym` holds the one custom symbol (TPS3823-33).

## How stimulation is made safe in hardware

The safety controller arms a latch (U303). The latch enables the 140 V boost and the high-voltage series switch. Any of these clears it without firmware:

- Stop button opened, or its cable broken
- Over-current on either channel (about 120 mA)
- Charger voltage present
- Watchdog timeout, brown-out or controller reset

When cleared, the boost is shut down, the series switch opens and both current setpoints are clamped to zero. Each channel's current sink is also limited to 101 mA by resistor values.

## Pin maps for firmware

**ESP32-S3:** IO1 VBAT_SENSE, IO2 ~CHG, IO4 ESP_TX, IO5 ESP_RX, IO6 STIM_ARMED, IO7 ~PGOOD, IO8 SDA0, IO9 SCL0, IO10 CLIP_INT, IO11 IMU_INT, IO12 SDA1, IO13 SCL1, IO14 POD_INT, IO17 LED_R, IO18 LED_G, IO19/20 USB, IO21 LED_B, IO47 BUZZ, IO48 MOTOR. LED lines are active low.

**STM32G071:** PA0/PA1 ISNS_A/B, PA2/PA3 UART TX/RX to ESP32, PA4/PA5 DAC_A/B, PA6/PA7 VMON_A/B, PA8-PA11 HSL_A, HSR_A, LSL_A, LSR_A, PB0 HV_SENSE, PB1 STOP_MON, PB2 ARMED_MON, PB3-PB6 HSL_B, HSR_B, LSL_B, LSR_B, PB7 ARM_CLK, PB8 WDI.

**Firmware rules:** never turn on HSx and LSx on the same side. Close the bridge before raising the DAC, and set the DAC to zero before opening it. Make PB8 an output before anything else, because a floating WDI turns the external watchdog off. Enable the internal watchdog too.

## Not proven or not decided

1. **140 V stage.** T401, Q401, R405, the clamp (R403, C403, D402) and the VC network are placeholders. Nothing has been simulated or built.
2. **Load limit.** By estimate, 100 mA is reachable only up to about 1.3 kOhm electrode-to-electrode, after the drop across C501. Measure on real pads.
3. **Current sink headroom** at 100 mA with 3.3 V gate drive on Q505/Q506. Bench test.
4. **Over-current margin.** Check that the 120 mA trip does not fire on normal pulse edges.
5. **Sourcing.** FQT3P20 and FQT4N20L were found listed as end-of-life or last shipments. Choose replacements before layout.
6. **No footprint yet:** T401 and J1. The other connector footprints are my suggestions.
7. **J1** needs creepage between the 140 V electrode pins and the charger pins, and plugs that cannot expose live contacts.
8. **Part numbers** marked TBD are not chosen. Check pin order and rating of the LED (D203), buzzer (BZ201) and motor (M201).
9. **Symbols:** U204 uses the LSM6DS3 symbol for the LSM6DSV16X (same pin list as far as checked). The TPS3823 symbol was drawn from its datasheet pinout.
10. **Finger clip** is assumed to be a module that runs from 3.3 V with an I2C pulse sensor.

## Check results (KiCad 7.0.11)

| Check | Result |
|---|---|
| Netlist against intended wiring, every pin | Match |
| ERC | 0 errors, 2 warnings |
| 4-way junctions, pin-on-pin joins | None found |
| Grid 1.27 mm, orthogonal wires | By construction |
| Unused pins flagged, PWR_FLAG on passive-fed rails | Done |
| Text overlap | Checked by eye on the printed pages |

The two warnings are IMU strap pins U204.1 and U204.2 tied to ground, where ground carries the power flag. This is intended.

**Rules only partly met**

- Several sheets have more than 50 % open space.
- C101 is drawn in the input protection block, not at U101. A note says to place it at pin 13.
- Passives and several other parts have MPN "TBD"; datasheet fields are empty.
- No bus was needed.
