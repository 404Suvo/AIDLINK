# PoultryCare ESP32 IoT Hardware Wiring & Electrical Safety Guide

This document details the complete hardware wiring, pin assignments, electrical level conditioning, and safety rules for integrating physical sensors and output devices with the **ESP32 DevKit V1 (30-pin / 38-pin)**.

---

## 1. Pin Assignment Summary

| Peripheral / Sensor | Signal Pin | ESP32 GPIO | Interface Type | Supply Voltage | Signal Level & Conditioning |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **DHT22 / AM2302** | DATA | **GPIO 4** | Digital (1-Wire) | 3.3V | 3.3V (4.7kΩ–10kΩ pull-up to 3.3V) |
| **Soil Moisture Sensor** | AO (Analog) | **GPIO 34** | Analog ADC (ADC1_CH6) | 3.3V | 0 – 3.0V Analog (Safe for ADC1) |
| **MQ-2 Smoke & Gas** | AO (Analog) | **GPIO 35** | Analog ADC (ADC1_CH7) | 5.0V (Heater) | 10kΩ / 20kΩ Voltage Divider to 3.3V max |
| **LM393 Flame Sensor** | DO (Digital) | **GPIO 27** | Digital Input | 3.3V | 3.3V Logic (Configurable active state) |
| **BH1750 Ambient Light** | SDA | **GPIO 21** | I2C Data | 3.3V | 3.3V I2C (Address: 0x23 default) |
| **BH1750 Ambient Light** | SCL | **GPIO 22** | I2C Clock | 3.3V | 3.3V I2C |
| **16×2 LCD (I2C PCF8574)** | SDA | **GPIO 21** | I2C Data | 5.0V | Shared I2C bus (Address: 0x27 or 0x3F) |
| **16×2 LCD (I2C PCF8574)** | SCL | **GPIO 22** | I2C Clock | 5.0V | Shared I2C bus |
| **5V Buzzer Control** | Base Drive | **GPIO 25** | Digital Output | 3.3V (Base) | PN2222A Low-side switch + 1kΩ Base resistor |

> [!IMPORTANT]
> **ADC1 Requirement for Wi-Fi**: On the ESP32, ADC2 channels cannot be read reliably while Wi-Fi is active because the Wi-Fi driver uses the ADC2 peripheral. GPIO34 (ADC1_CH6) and GPIO35 (ADC1_CH7) belong to ADC1 and are input-only, making them ideal and safe for analog sensing while Wi-Fi transmits.

---

## 2. Electrical Safety & Conditioning Circuits

### 2.1 3.3V Logic Warning
The ESP32 microcontroller operates strictly with **3.3V logic levels**. The absolute maximum voltage limit on any GPIO pin is **3.6V**. Connecting an unconditioned 5.0V signal directly to an ESP32 GPIO pin will degrade or permanently destroy the input buffer.

---

### 2.2 MQ-2 Smoke and Gas Sensor Circuit
* **Operating Voltage**: The internal tin dioxide ($SnO_2$) heating element requires **5.0V DC** and draws **~150–180 mA**.
* **Power Warning**: Never power the MQ-2 heater from an ESP32 GPIO or the 3.3V regulator rail. Connect VCC directly to the 5V power supply rail.
* **Output Voltage Divider**: Because the sensor is powered by 5V, its analog output pin (AO) can swing up to ~5.0V under high gas concentrations. A two-resistor voltage divider is required:
  ```
  MQ-2 AO Pin ────[ 10 kΩ (R1) ]────┬────> ESP32 GPIO 35 (ADC1_CH7)
                                    │
                              [ 20 kΩ (R2) ]
                                    │
                                   GND
  ```
  Calculation:
  $$V_{GPIO35} = V_{AO} \times \frac{R_2}{R_1 + R_2} = 5.0\text{V} \times \frac{20\text{k}\Omega}{30\text{k}\Omega} = 3.33\text{V maximum}$$
* **Warm-up Period**: The heater requires a 30-second initial warm-up before readings stabilize. Full electrochemical stabilization requires 24–48 hours of initial burn-in.

---

### 2.3 5V Buzzer Drive Circuit (PN2222A Low-Side Switch)
The ESP32 GPIO pins can source a maximum of 12–20 mA, whereas a standard 5V active or electromagnetic buzzer draws 30–50 mA. The PN2222A NPN transistor acts as a current amplifier and protects the ESP32.

```
       +5V Power Rail
             │
             ├───[ + Buzzer - ]───┐
             │         ▲          │
             └──[ 1N4148 Diode ]──┤  (Flyback diode: Cathode to +5V, Anode to Collector)
                       │          │
                                  ▼
                         Collector (C)
                                  ┌─────┐
  ESP32 GPIO 25 ──[ 1 kΩ ]──┬────┤  B  │ PN2222A NPN
                            │    │     │
                        [ 10 kΩ ] └─────┘
                            │       │ Emitter (E)
                           GND      ▼
                                   GND
```
* **Base Resistor (1 kΩ)**: Limits base current from GPIO25 to $\approx \frac{3.3\text{V} - 0.7\text{V}}{1\text{k}\Omega} = 2.6\text{mA}$, driving the transistor into full saturation.
* **Pull-down Resistor (10 kΩ)**: Keeps the transistor safely OFF during ESP32 boot-up and reset when GPIOs are in high-impedance state.
* **Flyback Diode (1N4148 or 1N4007)**: Absorbs high-voltage inductive kickback spikes when switching electromagnetic buzzers.

---

### 2.4 Soil Moisture Sensor
* **Preferred Sensor**: Capacitive Soil Moisture Sensor v1.2 (corrosion-resistant, non-electrolytic).
* **Power**: Connect VCC to **3.3V** and GND to **Common GND**.
* **Signal**: Connect Analog Output (AO) directly to **GPIO 34**.
* **Calibration**:
  - Dry air measurement (0% moisture reference): ~2800 – 3400 raw ADC.
  - Submerged in water (100% moisture reference): ~1100 – 1500 raw ADC.

---

### 2.5 I2C Bus Sharing (BH1750 and 16×2 LCD)
Both the BH1750 ambient light sensor and the I2C LCD backpack share the primary hardware I2C bus:
* **SDA**: ESP32 GPIO 21
* **SCL**: ESP32 GPIO 22
* **Addresses**:
  - BH1750: `0x23` (ADDR pin to GND)
  - PCF8574 16x2 LCD: `0x27` (or `0x3F` depending on chip variant A)
* The firmware includes an automatic I2C address bus scan at startup to verify and communicate with both devices simultaneously.

---

## 3. Power Supply Architecture

Connect a regulated **5V DC (minimum 2.0A)** external power supply to power the complete setup:
* **5V Rail**: Feeds ESP32 `VIN`, MQ-2 `VCC`, LCD `VCC`, and Buzzer `+`.
* **3.3V Rail (from ESP32 onboard regulator)**: Feeds DHT22 `VCC`, BH1750 `VCC`, Soil Sensor `VCC`, and Flame Sensor `VCC`.
* **Common Ground**: All GND pins must be tied together.

---

## 4. Hardware Verification Checklist Before Power-On

- [ ] All GND pins are interconnected to a common ground rail.
- [ ] MQ-2 analog output passes through the 10kΩ/20kΩ voltage divider before reaching GPIO35.
- [ ] Flyback diode polarity on buzzer is correct (Cathode/stripe facing +5V).
- [ ] PN2222A pinout verified (Flat face towards you: Emitter=1, Base=2, Collector=3).
- [ ] DHT22 has pull-up resistor on DATA line to 3.3V.
- [ ] No 5V power rails touch GPIO34, GPIO35, GPIO4, GPIO27, GPIO21, GPIO22, or GPIO25 directly.
