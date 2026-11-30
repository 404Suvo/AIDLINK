import json
import logging
from typing import Any, Dict, Optional
import paho.mqtt.publish as publish
from app.config import settings

logger = logging.getLogger(__name__)

def publish_device_command(
    device_id: str,
    command_id: str,
    command_type: str,
    payload: Optional[Dict[str, Any]] = None,
) -> bool:
    """
    Publish a remote command to an ESP32 device via MQTT broker.
    Topic: poultrycare/v1/devices/{device_id}/commands
    """
    topic = f"poultrycare/v1/devices/{device_id}/commands"
    msg_dict = {
        "command_id": command_id,
        "command_type": command_type,
        "payload": payload or {},
    }
    msg_str = json.dumps(msg_dict)

    auth = None
    if settings.MQTT_USERNAME and settings.MQTT_PASSWORD:
        auth = {
            "username": settings.MQTT_USERNAME,
            "password": settings.MQTT_PASSWORD,
        }

    try:
        publish.single(
            topic=topic,
            payload=msg_str,
            qos=1,
            hostname=settings.MQTT_BROKER_HOST,
            port=settings.MQTT_BROKER_PORT,
            auth=auth,
            client_id=f"api-cmd-pub-{command_id[:8]}",
        )
        logger.info(f"Published command {command_id} ({command_type}) to topic {topic}")
        return True
    except Exception as e:
        logger.error(f"Failed to publish command {command_id} to {topic}: {e}")
        return False
