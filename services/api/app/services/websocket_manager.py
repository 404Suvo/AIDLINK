import json
from typing import Dict, List, Optional
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        # Maps company_id -> list of active WebSockets
        self.active_connections: Dict[str, List[WebSocket]] = {}
        # Platform-wide superadmin connections
        self.superadmin_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket, company_id: Optional[str] = None, is_superadmin: bool = False):
        await websocket.accept()
        if is_superadmin:
            self.superadmin_connections.append(websocket)
        elif company_id:
            if company_id not in self.active_connections:
                self.active_connections[company_id] = []
            self.active_connections[company_id].append(websocket)

    def disconnect(self, websocket: WebSocket, company_id: Optional[str] = None, is_superadmin: bool = False):
        if is_superadmin and websocket in self.superadmin_connections:
            self.superadmin_connections.remove(websocket)
        elif company_id and company_id in self.active_connections:
            if websocket in self.active_connections[company_id]:
                self.active_connections[company_id].remove(websocket)
                if not self.active_connections[company_id]:
                    del self.active_connections[company_id]

    async def broadcast_to_tenant(self, company_id: str, message: dict):
        payload = json.dumps(message)
        # Send to tenant connections
        if company_id in self.active_connections:
            for connection in list(self.active_connections[company_id]):
                try:
                    await connection.send_text(payload)
                except Exception:
                    self.disconnect(connection, company_id)

        # Also broadcast to superadmins
        for connection in list(self.superadmin_connections):
            try:
                await connection.send_text(payload)
            except Exception:
                self.disconnect(connection, is_superadmin=True)


ws_manager = ConnectionManager()
