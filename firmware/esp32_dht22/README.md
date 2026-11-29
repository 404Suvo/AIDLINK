# PoultryCare ESP32 + DHT22 Firmware Project

## 1. Hardware Specifications
- **Board:** ESP32 DevKit V1 (ESP-WROOM-32)
- **Sensor:** DHT22 (Aosong AM2302)
- **Pins:**
  - VCC → 3.3V
  - GND → GND
  - DATA → GPIO4 (with 10kΩ pull-up resistor to 3.3V)

> [!WARNING]
> Always verify the physical pin marking on your specific development board before powering on! If using a different pin, update `DHT_PIN` in `config.h`.

## 2. Flashing Instructions (Arduino IDE)
1. Install the ESP32 board package in Arduino IDE:
   - File → Preferences → Additional Boards Manager URLs:
   - `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
2. Install library dependencies via Library Manager (`Ctrl+Shift+I`):
   - `PubSubClient` by Nick O'Leary
   - `DHT sensor library` by Adafruit
   - `Adafruit Unified Sensor`
   - `ArduinoJson` by Benoit Blanchon (v6 or v7)
3. Copy `config.h.example` to `config.h` and fill in Wi-Fi and MQTT broker IP.
4. Select board: `DOIT ESP32 DEVKIT V1` and COM Port.
5. Click **Upload** and open Serial Monitor at **115200 baud**.
