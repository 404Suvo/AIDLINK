#ifndef POULTRYCARE_TELEMETRY_MANAGER_H
#define POULTRYCARE_TELEMETRY_MANAGER_H

#include <ArduinoJson.h>
#include "config.h"
#include "sensor_manager.h"

class TelemetryManager {
private:
    unsigned long sequenceNumber;

public:
    TelemetryManager() : sequenceNumber(0) {}

    String buildTelemetryJson(
        const SensorReadings& r,
        bool buzzerState,
        const String& timestamp
    ) {
        sequenceNumber++;

        // Allocate JSON document on stack
        StaticJsonDocument<1024> doc;

        doc["schema_version"] = 1;
        doc["device_id"] = DEVICE_ID;
        doc["sequence"] = sequenceNumber;

        if (timestamp.length() > 0) {
            doc["captured_at"] = timestamp;
        } else {
            doc["captured_at"] = (char*)nullptr;
        }

        doc["firmware_version"] = FIRMWARE_VERSION;

        // Metric fields (null if sensor disconnected/error)
        if (!isnan(r.temperature_c)) {
            doc["temperature_c"] = serialized(String(r.temperature_c, 2));
        } else {
            doc["temperature_c"] = (char*)nullptr;
        }

        if (!isnan(r.humidity_pct)) {
            doc["humidity_pct"] = serialized(String(r.humidity_pct, 2));
        } else {
            doc["humidity_pct"] = (char*)nullptr;
        }

        doc["soil_moisture_raw"] = r.soil_moisture_raw;

        if (!isnan(r.soil_moisture_pct)) {
            doc["soil_moisture_pct"] = serialized(String(r.soil_moisture_pct, 1));
        } else {
            doc["soil_moisture_pct"] = (char*)nullptr;
        }

        if (!isnan(r.light_lux)) {
            doc["light_lux"] = serialized(String(r.light_lux, 1));
        } else {
            doc["light_lux"] = (char*)nullptr;
        }

        doc["smoke_raw"] = r.smoke_raw;
        doc["flame_detected"] = r.flame_detected;
        doc["buzzer_state"] = buzzerState;

        // Nested sensor status health map
        JsonObject statusObj = doc.createNestedObject("sensor_status");
        statusObj["dht22"] = r.dht_status;
        statusObj["soil"] = r.soil_status;
        statusObj["mq2"] = r.mq2_status;
        statusObj["bh1750"] = r.bh1750_status;
        statusObj["flame"] = r.flame_status;

        String output;
        serializeJson(doc, output);
        return output;
    }

    unsigned long getSequence() const {
        return sequenceNumber;
    }
};

#endif // POULTRYCARE_TELEMETRY_MANAGER_H
