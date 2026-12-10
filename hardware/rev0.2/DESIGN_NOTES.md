# NMES rehab unit: schematic and PCB rev 0.2

**Prototype. Not for use on a person.** Nothing has been built, powered or simulated. No qualified safety engineer has reviewed it, and no medical standard (for example IEC 60601) is claimed.

## Open it

Open `nmes_unit.kicad_pro` (KiCad 7 file format; KiCad 10 opens it and converts on save). It holds the schematic and the board. KiCad 10 may add library-mismatch warnings that KiCad 7 does not show.

| File or folder | Content |
|---|---|
| nmes_unit.kicad_pcb | The routed board |
| nmes_unit.kicad_sch and the other .kicad_sch | Schematic, 7 pages |
| nmes_unit_schematic.pdf | Printout of the schematic |
| nmes_unit.step | 3D model of the assembled board with battery, for the enclosure |
| fab/ | Gerbers and drill (zip), BOM, placement file |
| nmes.pretty, 3d/ | Custom footprints and the simplified 3D bodies |

## For the enclosure

Distances are in mm, seen from the component side, measured from the top-left corner (x to the right, y down). In the STEP file that corner is at x = 50, y = -50, and the underside of the board is at z = 0.

| Item | Value |
|---|---|
| Board | 115 x 90 x 1.6, corner radius 4 |
| Mounting holes, M3 | (4, 10), (57, 4), (4, 86), (111, 86), (111, 35) |
| Tallest part above the board | about 10 (buzzer, capacitor, transformer 8.9) |
| Battery, 103450 behind the board | x 15 to 67, y 38 to 72, 10 thick, 3 gap |
| Total depth, board and battery | 24.6 |
| J1, pads and charger | right edge, centre y = 60, plug enters from the side |
| SW101, power slide switch | bottom edge, x = 37 |
| Status LEDs | (48, 20), (48, 23), (48, 26): need a light pipe or window |
| Buzzer | (16, 41): needs sound holes |
| ESP32 antenna | top edge, x 19 to 37: keep metal and the battery away |

J202 (finger clip), J203 (shin pod), J101 (battery), J301 (Stop button), M201 (motor), J201 and J302 (programming) are top-entry connectors inside the case. The enclosure needs room above them and a way out for the cables. SW201 (boot button) is inside the case.

## Board

4 layers: parts and signals on top, ground plane, 3.3 V plane, signals on the bottom. All parts are on top. Smallest track 0.2, smallest gap 0.15, vias 0.5/0.3 (a few 0.45/0.2 under the regulator pads, 0.8/0.4 on power). Gaps around 140 V nets are at least 0.4. Check these against the fabricator's capability, and order with 1.6 mm thickness.

Do not fit **R103** and **R422**. R422 is the high-voltage link: while it is empty, 140 V cannot reach the electrodes. TP401 and TP402 are test points.

The routing was done with a script written for this board and passes KiCad's design-rule check. It was not tuned for noise or EMI. The 140 V supply layout (T401, Q401, R405, input capacitors) is the first place to look if it is noisy or unstable.

## How stimulation is made safe in hardware

The safety controller arms a latch (U303). The latch enables the 140 V boost and the high-voltage series switch. Any of these clears it without firmware:

- Stop button opened, or its cable broken
- Over-current on either channel (about 120 mA)
- Charger voltage present
- Watchdog timeout, brown-out or controller reset

When cleared, the boost is shut down, the series switch opens and both current setpoints are clamped to zero. Each channel's current sink is also limited to 101 mA by resistor values. None of this has been tested.

## Pin maps for firmware

**ESP32-S3:** IO1 VBAT_SENSE, IO2 ~CHG, IO4 ESP_TX, IO5 ESP_RX, IO6 STIM_ARMED, IO7 ~PGOOD, IO8 SDA0, IO9 SCL0, IO10 CLIP_INT, IO11 IMU_INT, IO12 SDA1, IO13 SCL1, IO14 POD_INT, IO17 LED_R, IO18 LED_G, IO19/20 USB, IO21 LED_B, IO47 BUZZ, IO48 MOTOR. LED lines are active low.

**STM32G071:** PA0/PA1 ISNS_A/B, PA2/PA3 UART TX/RX to ESP32, PA4/PA5 DAC_A/B, PA6/PA7 VMON_A/B, PA8-PA11 HSL_A, HSR_A, LSL_A, LSR_A, PB0 HV_SENSE, PB1 STOP_MON, PB2 ARMED_MON, PB3-PB6 HSL_B, HSR_B, LSL_B, LSR_B, PB7 ARM_CLK, PB8 WDI.

**Firmware rules:** never turn on HSx and LSx on the same side. Close the bridge before raising the DAC, and set the DAC to zero before opening it. Make PB8 an output before anything else, because a floating WDI turns the external watchdog off. Enable the internal watchdog too.

## Changes since rev 0.1

- **Charger input protection fixed.** D101 was drawn as a two-way type. Fitted by its band, it would have shorted the charger input. D201 and D202 changed the same way.
- Real parts and footprints for T401 (Coilcraft DA2032), J1 (Molex Micro-Fit 43045-0600), Q401, R405, C407, C501, the buzzer; BSP317P and BSP297 replace the end-of-life MOSFETs.
- LT3757 gate supply tied to the battery rail and compensation changed (47k, 220n), so that it can drive the switch on a low battery.
- RGB LED replaced by three single LEDs. R422 high-voltage link added.

## Check before ordering or powering

1. Passives and several other parts have MPN "TBD" in the BOM. The assembler needs them chosen, with at least the voltage and power ratings in the BOM.
2. Check pin order of the buzzer (BZ201), motor (M201), battery pack at J101 (1 = +, 2 = NTC, 3 = ground) and the sensor cables.
3. Compare the DA2032, Micro-Fit and 2220 capacitor footprints with the manufacturer drawings.
4. Coilcraft states its parts are not for medical or high-risk use without its approval.
5. 100 mA is reachable only up to about 1.25 kOhm electrode to electrode (estimate).
6. Compensation, current-sink headroom and the 120 mA trip margin need bench tests, first into resistors.
7. J1 carries 140 V and charger pins in one socket. Creepage, and plugs that cannot expose live contacts, still need review.
8. U204 uses the LSM6DS3 symbol for the LSM6DSV16X. The TPS3823 symbol was drawn from its datasheet.

## Check results (KiCad 7.0.11)

| Check | Result |
|---|---|
| Netlist against intended wiring | 210 parts, 154 nets, no problems |
| Board pads against the netlist | 637 pads, no mismatch |
| Design-rule check on the board | 0 violations, 0 unconnected |
| Electrical-rule check on the schematic | 1 error, 2 warnings, all intended |

The error is INTVCC of U401 (an output pin type) tied to the battery rail; the datasheet allows this when the input is below 17.5 V. The warnings are IMU strap pins U204.1 and U204.2 tied to ground.
