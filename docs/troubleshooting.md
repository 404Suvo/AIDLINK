# PoultryCare IoT Hardware & Connectivity Troubleshooting Guide

This guide covers common issues encountered during physical assembly, network configuration, firmware execution, and cloud integration.

---

## 1. Electrical & Hardware Issues

### A. 16x2 LCD Displays Solid White/Black Rectangles or Nothing
* **Cause 1: Backlight Contrast Misadjusted**: 90% of LCD issues are caused by the onboard potentiometer on the PCF8574 backpack.
  * **Fix**: Use a small flathead screwdriver to slowly turn the blue trimpot on the back of the LCD until text characters become sharp and dark against the blue backlight.
* **Cause 2: Incorrect I2C Address**: The backpack may be wired to `0x3F` instead of `0x27`.
  * **Fix**: The firmware includes an automatic I2C bus scanner that tests both `0x27` and `0x3F` on boot. Check the Serial Monitor (`115200` baud) for `[Display] Found LCD at 0x27`.
* **Cause 3: Swapped I2C Lines**:
  * **Fix**: Ensure ESP32 `GPIO21` connects to `SDA` and `GPIO22` connects to `SCL`.

### B. Buzzer Does Not Sound or Emits a Very Faint Click
* **Cause 1: Active vs Passive Buzzer**:
  * An **Active Buzzer** has an internal oscillating circuit and produces an audible tone when given DC 5V.
  * A **Passive Buzzer** requires a PWM wave (e.g., using `ledcWrite()` in ESP32) to generate audio.
  * **Fix**: If using a passive buzzer, enable the PWM driver in `buzzer_manager.h` or replace it with a 5V active buzzer.
* **Cause 2: PN2222A Transistor Pinout Inverted**:
  * Looking at the flat face of a TO-92 PN2222A with pins pointing down:
    - Pin 1 (Left) = **Emitter** &rarr; Ground (`GND`)
    - Pin 2 (Center) = **Base** &rarr; 1kΩ Resistor &rarr; `GPIO25`
    - Pin 3 (Right) = **Collector** &rarr; Buzzer Negative (`-`)
  * Buzzer Positive (`+`) must connect to **5V VIN**.

### C. DHT22 Reads `NaN` or `-999.0`
* **Cause 1: Missing Pull-Up Resistor**: The DHT22 single-wire bus requires a 4.7kΩ–10kΩ pull-up resistor between the DATA pin and 3.3V.
* **Cause 2: Incorrect Sampling Interval**: DHT22 sensors cannot be polled faster than once every 2 seconds. Polling faster causes the sensor internal microcontroller to lock up.

### D. Soil Moisture Always Reads 0% or 100%
* **Cause 1: Incorrect Calibration Constants**: Different capacitive sensor revisions produce different voltage ranges.
  * **Fix**: Read the raw ADC value printed on the serial console when the probe is in dry air and when dipped in water. Update `SOIL_DRY_ADC` and `SOIL_WET_ADC` in `config.h`.
* **Cause 2: Wi-Fi ADC2 Collision**: If you wired the sensor to an ADC2 pin (e.g., GPIO 2, 4, 12-15, 25-27), the reading will fail whenever Wi-Fi is transmitting.
  * **Fix**: Use only **ADC1 Channel 6 (GPIO34)**.

### E. MQ-2 Sensor Reads Constant Zero or Saturates
* **Cause 1: Cold Heater**: The MQ-2 internal heater coil requires 5V at ~150mA. If powered from 3.3V, the sensor will not function.
  * **Fix**: Connect MQ-2 VCC strictly to the **5V VIN** pin or an external 5V supply.
* **Cause 2: Reversed Voltage Divider**: Ensure the 10kΩ resistor connects between MQ-2 Analog Out and `GPIO35`, and the 20kΩ resistor connects between `GPIO35` and `GND`.

---

## 2. Network & MQTT Broker Issues

### A. Wi-Fi Keeps Disconnecting or Will Not Connect
* **Cause 1: 5 GHz Wi-Fi Network**: ESP32 DevKit V1 only supports **2.4 GHz 802.11 b/g/n** networks. It cannot see or connect to 5 GHz SSIDs.
  * **Fix**: Ensure your router broadcasts an independent 2.4 GHz SSID.
* **Cause 2: Insufficient USB Power During Wi-Fi Burst**: Wi-Fi transmission bursts can draw up to 350mA peak. If powered from an unpowered USB hub, the ESP32 will suffer brownout resets (`Brownout detector was triggered`).
  * **Fix**: Connect directly to a powered PC port or dedicated 5V/2A wall adapter. Add a 100µF capacitor across the ESP32 `3V3` and `GND` pins.

### B. MQTT Client State -2 (Connection Refused / Host Unreachable)
* **Cause**: The ESP32 cannot reach the broker IP address specified in `MQTT_BROKER_HOST`.
  * **Fix 1**: Do NOT use `localhost` or `127.0.0.1` in `config.h`. You must enter your host machine's actual LAN IP address (e.g., `192.168.1.100`).
  * **Fix 2**: Check host firewall settings. Ensure inbound TCP traffic on port `1883` is allowed.
  * **Fix 3**: If using Docker for Mosquitto, ensure port `1883:1883` is bound to `0.0.0.0`.

### C. MQTT Client State 5 (Connection Unauthorized)
* **Cause**: Mosquitto ACL or username/password mismatch.
  * **Fix**: Verify `MQTT_USER` and `MQTT_PASSWORD` in `config.h` match the entries in your Mosquitto `passwd` and `acl` files.

---

## 3. Backend & Dashboard Issues

### A. Dashboard Displays "STALE (>45s)" Alert
* **Cause 1: Ingestion Worker Not Running**: The FastAPI REST server may be running, but the asynchronous MQTT ingestion worker (`services/api/app/worker.py`) is stopped.
  * **Fix**: Start the worker process:
    ```bash
    cd services/api
    .venv\Scripts\python -m app.worker
    ```
* **Cause 2: Device ID Mismatch**: The device ID in firmware does not match a registered device in the database.
  * **Fix**: Check worker logs for `Rejected telemetry: Device 'xyz' is not registered`. Register the device in `/devices`.

### B. Remote Two-Way Commands Remain in "PENDING" State
* **Cause 1: Device Not Subscribed**: The ESP32 reconnected but failed to re-subscribe to its command topic.
  * **Fix**: Firmware v1.0.0 automatically re-subscribes in `mqtt_manager.h` inside `reconnect()`. Check Serial Monitor for `[MQTT] Subscribed to poultrycare/v1/devices/.../commands`.
* **Cause 2: Mosquitto ACL Read Permission**: Ensure your Mosquitto ACL includes `topic read poultrycare/v1/devices/{device_id}/commands`.
