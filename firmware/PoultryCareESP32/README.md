# PoultryCare ESP32 IoT Firmware

Production-grade C++ Arduino/PlatformIO firmware for the **ESP32 DevKit V1** microcontroller connected to the **PoultryCare Agribusiness IoT Platform**.

---

## 1. Supported Sensors & Peripherals

1. **DHT22 / AM2302**: Temperature (-40 to 80 °C) & Relative Humidity (0 to 100% RH) on GPIO4.
2. **Capacitive Soil Moisture v1.2**: Corrosion-free analog moisture measurement on GPIO34 (ADC1_CH6).
3. **MQ-2 Smoke & Gas**: Analog flammable gas/smoke detection on GPIO35 (ADC1_CH7) with a 10kΩ/20kΩ voltage divider.
4. **BH1750 (GY-302)**: Calibrated ambient light intensity in lux via I2C (GPIO21 SDA, GPIO22 SCL).
5. **LM393 Flame Sensor**: Fast digital infrared flame detection on GPIO27.
6. **5V Buzzer**: Audible warning and local safety interlock driven by PN2222A NPN transistor on GPIO25.
7. **16×2 LCD with I2C Backpack**: Real-time cyclical farm status display on shared I2C bus.

---

## 2. Firmware Architecture

```
firmware/PoultryCareESP32/
├── PoultryCareESP32.ino   # Main setup and loop with non-blocking scheduling
├── config.h.example       # Pinout, Wi-Fi, and MQTT configuration template
├── config.h               # Local active configuration (ignored by git)
├── wifi_manager.h         # Wi-Fi STA connection, auto-reconnection, NTP time sync
├── mqtt_manager.h         # Mosquitto client, LWT offline/online status, QoS 1 publishing, command subscriber
├── sensor_manager.h       # Non-blocking acquisition, range validation, sensor error detection
├── display_manager.h      # PCF8574 16x2 LCD interface with address auto-scan
├── buzzer_manager.h       # Low-side driver, pulse/warning/emergency safety patterns
├── telemetry_manager.h    # Compact JSON encoder matching PoultryCare API specification
└── platformio.ini         # PlatformIO dependency and build definitions
```

---

## 3. How to Flash the Firmware

### Option A: Using Arduino IDE (2.x)
1. Install **ESP32 Board Support** in Arduino IDE:
   - Go to **File -> Preferences**.
   - Add to *Additional Boards Manager URLs*: `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`.
   - Open **Tools -> Board -> Boards Manager**, search for `esp32` by Espressif Systems, and click **Install**.
2. Install Required Libraries via **Sketch -> Include Library -> Manage Libraries**:
   - `ArduinoJson` (v7.x by Benoit Blanchon)
   - `PubSubClient` (by Nick O'Leary)
   - `DHT sensor library` (by Adafruit)
   - `Adafruit Unified Sensor` (by Adafruit)
   - `BH1750` (by Christopher Laws)
   - `LiquidCrystal_I2C` (by Marco Schwartz / Frank de Brabander)
3. Copy `config.h.example` to `config.h`:
   - Set `WIFI_SSID` and `WIFI_PASSWORD`.
   - Set `MQTT_SERVER` to your development machine's **LAN IP address** (e.g. `192.168.1.100`).
   - Set `DEVICE_ID` matching your registered PoultryCare device (e.g. `esp32-devkit-001`).
4. Select **Tools -> Board -> ESP32 Arduino -> DOIT ESP32 DEVKIT V1**.
5. Connect your ESP32 via Micro-USB, select the COM port under **Tools -> Port**, and click **Upload**.
6. Open **Serial Monitor** at **115200 baud** to view real-time connection and telemetry logs.

### Option B: Using PlatformIO (VS Code / CLI)
1. Navigate to the firmware directory:
   ```bash
   cd firmware/PoultryCareESP32
   ```
2. Copy configuration:
   ```bash
   cp config.h.example config.h
   ```
3. Edit `config.h` with your network credentials and LAN IP.
4. Compile and upload:
   ```bash
   pio run --target upload
   pio device monitor -b 115200
   ```
