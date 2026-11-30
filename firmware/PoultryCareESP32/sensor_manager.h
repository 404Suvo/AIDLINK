#ifndef POULTRYCARE_SENSOR_MANAGER_H
#define POULTRYCARE_SENSOR_MANAGER_H

#include <Arduino.h>
#include <DHT.h>
#include <Wire.h>
#include <BH1750.h>
#include "config.h"

struct SensorReadings {
    float temperature_c;
    float humidity_pct;
    int soil_moisture_raw;
    float soil_moisture_pct;
    float light_lux;
    int smoke_raw;
    bool flame_detected;

    // Status strings: "OK", "ERROR", "WARMING_UP", "DISCONNECTED"
    String dht_status;
    String soil_status;
    String mq2_status;
    String bh1750_status;
    String flame_status;
};

class SensorManager {
private:
    DHT dht;
    BH1750 lightMeter;
    bool bh1750Detected;
    unsigned long bootTime;

public:
    SensorManager() :
        dht(PIN_DHT22, DHT_TYPE),
        lightMeter(0x23),
        bh1750Detected(false),
        bootTime(0) {}

    void begin() {
        bootTime = millis();

        // 1. Initialize DHT22
        Serial.printf("[SENSORS] Initializing DHT22 on GPIO%d...\n", PIN_DHT22);
        dht.begin();

        // 2. Configure Analog Pins (ADC1)
        pinMode(PIN_SOIL_AO, INPUT);
        pinMode(PIN_MQ2_AO, INPUT);
        analogReadResolution(12); // 12-bit ADC: 0 - 4095
        analogSetAttenuation(ADC_11db); // Full-scale input voltage ~0 - 3.3V

        // 3. Configure Flame Sensor (Digital Input)
        pinMode(PIN_FLAME_DO, INPUT);

        // 4. Initialize I2C Bus & BH1750
        Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
        if (lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) {
            bh1750Detected = true;
            Serial.println(F("[SENSORS] BH1750 Ambient Light Sensor initialized (0x23)"));
        } else {
            bh1750Detected = false;
            Serial.println(F("[SENSORS] BH1750 not found on I2C bus (will report DISCONNECTED)"));
        }
    }

    SensorReadings readAll() {
        SensorReadings r;
        unsigned long now = millis();

        // -------------------------------------------------------------
        // 1. DHT22: Temperature & Relative Humidity
        // -------------------------------------------------------------
        float t = dht.readTemperature();
        float h = dht.readHumidity();

        if (isnan(t) || isnan(h) || t < -40.0 || t > 80.0 || h < 0.0 || h > 100.0) {
            r.temperature_c = NAN;
            r.humidity_pct = NAN;
            r.dht_status = "ERROR";
        } else {
            r.temperature_c = t;
            r.humidity_pct = h;
            r.dht_status = "OK";
        }

        // -------------------------------------------------------------
        // 2. Soil Moisture Sensor (Analog ADC on GPIO34)
        // -------------------------------------------------------------
        // Capacitive sensor: High raw ADC in dry air, lower in water
        int rawSoil = analogRead(PIN_SOIL_AO);
        r.soil_moisture_raw = rawSoil;

        if (rawSoil <= 50 || rawSoil >= 4080) {
            // Disconnected or floating pin
            r.soil_moisture_pct = NAN;
            r.soil_status = (rawSoil <= 50) ? "DISCONNECTED" : "ERROR";
        } else {
            // Convert to calibrated percentage based on calibration points
            float pct = map(rawSoil, SOIL_ADC_DRY_AIR, SOIL_ADC_WET_WATER, 0, 100);
            if (pct < 0.0) pct = 0.0;
            if (pct > 100.0) pct = 100.0;
            r.soil_moisture_pct = pct;
            r.soil_status = "OK";
        }

        // -------------------------------------------------------------
        // 3. MQ-2 Smoke and Gas Sensor (Analog ADC on GPIO35)
        // -------------------------------------------------------------
        int rawMq2 = analogRead(PIN_MQ2_AO);
        r.smoke_raw = rawMq2;

        if (now - bootTime < MQ2_WARMUP_TIME_MS) {
            r.mq2_status = "WARMING_UP";
        } else if (rawMq2 <= 20) {
            r.mq2_status = "DISCONNECTED";
        } else {
            r.mq2_status = "OK";
        }

        // -------------------------------------------------------------
        // 4. BH1750 Ambient Light (I2C)
        // -------------------------------------------------------------
        if (bh1750Detected) {
            float lux = lightMeter.readLightLevel();
            if (lux < 0.0) {
                r.light_lux = NAN;
                r.bh1750_status = "ERROR";
            } else {
                r.light_lux = lux;
                r.bh1750_status = "OK";
            }
        } else {
            r.light_lux = NAN;
            r.bh1750_status = "DISCONNECTED";
        }

        // -------------------------------------------------------------
        // 5. LM393 Flame Sensor (Digital Input on GPIO27)
        // -------------------------------------------------------------
        int flamePinVal = digitalRead(PIN_FLAME_DO);
        if (FLAME_ACTIVE_LOW) {
            r.flame_detected = (flamePinVal == LOW);
        } else {
            r.flame_detected = (flamePinVal == HIGH);
        }
        r.flame_status = "OK";

        return r;
    }
};

#endif // POULTRYCARE_SENSOR_MANAGER_H
