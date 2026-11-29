from datetime import datetime, timezone
from typing import Optional
from app.config import settings
from app.models.device import Device, DeviceConnectionStatus


def compute_device_status(device: Device) -> DeviceConnectionStatus:
    if not device.is_enabled:
        return DeviceConnectionStatus.DISABLED
    if device.total_readings_count == 0 or not device.last_seen_at:
        return DeviceConnectionStatus.AWAITING_FIRST_READING

    now = datetime.utcnow()
    # Check if last_seen_at is within timeout
    diff_seconds = (now - device.last_seen_at).total_seconds()
    if diff_seconds <= settings.HEARTBEAT_TIMEOUT_SECONDS:
        return DeviceConnectionStatus.ONLINE
    return DeviceConnectionStatus.OFFLINE
