# PoultryCare Hardware Device Onboarding & Registration Guide

This guide walks administrators and farm operators through registering a physical ESP32 monitoring unit, mapping it into the farm hierarchy, and establishing end-to-end MQTT connectivity.

---

## 1. Prerequisites

Before flashing the hardware, ensure you have:
1. An active PoultryCare administrator account (`COMPANY_ADMIN` or `SUPER_ADMIN`).
2. An existing **Farm**, **Shed**, and **Section** created in PoultryCare.
3. A unique Device ID (e.g., `esp32-shed1-sec1`) that adheres to standard alphanumeric naming.
4. The local IP address of your Mosquitto MQTT broker.

---

## 2. Registering the Device in PoultryCare

You can register your device either via the Next.js web application or directly via the REST API.

### Option A: Via Next.js Web Interface
1. Log in to PoultryCare at `http://localhost:3000` (or your deployed server domain).
2. Navigate to **Devices** (`/devices`) from the sidebar.
3. Click the **Register Device** button in the header.
4. Fill in the modal form:
   - **Device Identifier (Hardware ID)**: e.g., `esp32-shed1-sec1` (must match `DEVICE_ID` in `config.h`).
   - **Device Name**: e.g., `Shed 1 Broiler Section A Edge Monitor`.
   - **Device Type**: Select `ESP32_DEVKIT_V1_DHT22` (Full IoT Suite).
   - **Section Assignment**: Select the Target Shed & Section.
5. Click **Register Device**. The system will register the unit and automatically create entries for the 5 sensor modules:
   - `DHT22` (Temperature & Humidity)
   - `CAPACITIVE_SOIL` (Litter Moisture)
   - `MQ2_GAS` (Air Quality / Smoke)
   - `BH1750_LUX` (Ambient Lux)
   - `FLAME` (Emergency Fire Monitor)

### Option B: Via REST API (`curl` or Postman)

Send an authenticated `POST` request to `/api/v1/devices/`:

```bash
curl -X POST "http://localhost:8000/api/v1/devices/" \
  -H "Authorization: Bearer <YOUR_JWT_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "device_id": "esp32-shed1-sec1",
    "name": "Shed 1 Section 1 Primary Monitor",
    "device_type": "ESP32_DEVKIT_V1_DHT22",
    "section_id": "YOUR_SECTION_UUID"
  }'
```

---

## 3. Configuring MQTT Broker Access Control (ACL)

To enforce strict security on your Mosquitto broker:

1. Open `infra/mosquitto/acl.example` or your active Mosquitto `acl` file.
2. Add the permissions block for your new device:

```text
user esp32-shed1-sec1
topic write poultrycare/v1/devices/esp32-shed1-sec1/telemetry
topic write poultrycare/v1/devices/esp32-shed1-sec1/availability
topic write poultrycare/v1/devices/esp32-shed1-sec1/command-ack
topic read poultrycare/v1/devices/esp32-shed1-sec1/commands
```

3. If using user/password authentication, generate the password in `infra/mosquitto/passwd`:
```bash
mosquitto_passwd -b /etc/mosquitto/passwd esp32-shed1-sec1 YourStrongDevicePassword!
```

---

## 4. Flashing the Firmware

1. Open `firmware/PoultryCareESP32/config.h`.
2. Update the network and device identifiers:
   ```cpp
   #define WIFI_SSID           "YourFarmWiFiSSID"
   #define WIFI_PASSWORD       "YourWiFiPassword"
   #define MQTT_BROKER_HOST    "192.168.1.100"      // IP of your backend server
   #define MQTT_BROKER_PORT    1883
   #define MQTT_USER           "esp32-shed1-sec1"
   #define MQTT_PASSWORD       "YourStrongDevicePassword!"
   #define DEVICE_ID           "esp32-shed1-sec1"
   ```
3. Connect the ESP32 via Micro-USB to your computer.
4. Compile and flash using PlatformIO:
   ```bash
   cd firmware/PoultryCareESP32
   pio run --target upload
   ```
   Or open `PoultryCareESP32.ino` in Arduino IDE, select **ESP32 Dev Module**, and click **Upload**.

---

## 5. Verification Checklist

1. **Serial Monitor Output (115200 baud)**:
   - `[WiFi] Connected! IP: 192.168.1.155`
   - `[NTP] Time synchronized via pool.ntp.org`
   - `[MQTT] Connected to 192.168.1.100:1883`
   - `[MQTT] Published LWT ONLINE announcement.`
   - `[Telemetry] Publishing packet (seq: 1)`

2. **Backend Ingestion Worker Logs**:
   ```
   [MQTT-WORKER] Device 'esp32-shed1-sec1' availability status: ONLINE
   [MQTT-WORKER] Accepted PHYSICAL telemetry: Device=esp32-shed1-sec1, Seq=1, Temp=28.4°C, Hum=63.2%
   ```

3. **Website Live View**:
   - Navigate to `/monitoring` in the web application.
   - Select the Section where the device was registered.
   - The status badge will show `ONLINE` (green) and `PHYSICAL HARDWARE`.
   - The 8 sensor gauges will reflect live readings within 10 seconds.
