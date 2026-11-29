from typing import Optional
from pydantic import BaseModel, Field


class SimulationReadingIn(BaseModel):
    farm_id: str
    shed_id: str
    section_id: str
    temperature_c: Optional[float] = Field(None, ge=-10.0, le=60.0)
    humidity_pct: Optional[float] = Field(None, ge=0.0, le=100.0)
    light_lux: Optional[float] = Field(None, ge=0.0, le=100000.0)
    soil_moisture_pct: Optional[float] = Field(None, ge=0.0, le=100.0)
    smoke_gas_ppm: Optional[float] = Field(None, ge=0.0, le=5000.0)


class SimulationControlRequest(BaseModel):
    action: str  # "START", "PAUSE", "RESET", "GENERATE_SPIKE"
    target_metric: Optional[str] = None
    target_section_id: Optional[str] = None
