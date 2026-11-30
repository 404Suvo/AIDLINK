export type UserRole = "SUPER_ADMIN" | "COMPANY_ADMIN" | "COMPANY_STAFF" | "FARMER";

export type CompanyStatus = "ACTIVE" | "PENDING" | "SUSPENDED";
export type EntityStatus = "ACTIVE" | "INACTIVE" | "MAINTENANCE";
export type FlockStatus = "ACTIVE" | "HARVESTED" | "QUARANTINED" | "ARCHIVED";
export type DeviceConnectionStatus = "AWAITING_FIRST_READING" | "ONLINE" | "OFFLINE" | "DISABLED";
export type TelemetrySource = "PHYSICAL" | "SIMULATED";
export type TelemetryMetric = "TEMPERATURE" | "HUMIDITY" | "LIGHT" | "SOIL_MOISTURE" | "SMOKE_GAS" | "FLAME";
export type AlertSeverity = "NORMAL" | "WARNING" | "CRITICAL";
export type AlertStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
export type AlertEventType = "TRIGGERED" | "ESCALATED" | "DE_ESCALATED" | "NORMALIZED_CONDITION" | "ACKNOWLEDGED" | "RESOLVED";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  company_id?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Company {
  id: string;
  name: string;
  status: CompanyStatus;
  contact_email?: string;
  phone?: string;
  address?: string;
  created_at: string;
}

export interface Flock {
  id: string;
  company_id: string;
  section_id: string;
  batch_identifier: string;
  bird_count: number;
  initial_count: number;
  placement_date: string;
  status: FlockStatus;
  notes?: string;
}

export interface Section {
  id: string;
  company_id: string;
  shed_id: string;
  name: string;
  status: EntityStatus;
  flocks: Flock[];
}

export interface Shed {
  id: string;
  company_id: string;
  farm_id: string;
  name: string;
  status: EntityStatus;
  sections: Section[];
}

export interface Farm {
  id: string;
  company_id: string;
  name: string;
  location?: string;
  status: EntityStatus;
  sheds: Shed[];
  created_at: string;
}

export interface SensorModule {
  id: string;
  module_type: TelemetryMetric;
  unit: string;
  is_physical: boolean;
}

export interface Device {
  id: string;
  company_id: string;
  device_id: string;
  name: string;
  device_type: string;
  section_id?: string | null;
  firmware_version: string;
  is_enabled: boolean;
  last_seen_at?: string | null;
  last_sequence: number;
  total_readings_count: number;
  connection_status: DeviceConnectionStatus;
  sensor_modules: SensorModule[];
}

export interface TelemetryReading {
  id: string;
  company_id: string;
  farm_id: string;
  shed_id: string;
  section_id: string;
  device_id?: string;
  metric: TelemetryMetric;
  value: number;
  unit: string;
  source: TelemetrySource;
  sequence?: number;
  captured_at?: string;
  received_at: string;
}

export interface LatestTelemetryOverview {
  section_id: string;
  section_name: string;
  shed_id: string;
  shed_name: string;
  farm_id: string;
  farm_name: string;
  temperature_c?: number;
  humidity_pct?: number;
  light_lux?: number;
  soil_moisture_pct?: number;
  soil_moisture_raw?: number;
  smoke_raw?: number;
  smoke_gas_ppm?: number;
  flame_detected?: boolean;
  buzzer_state?: boolean;
  sensor_status?: Record<string, string>;
  connection_status?: DeviceConnectionStatus;
  last_reading_at?: string;
  has_physical_data: boolean;
  active_device_id?: string;
}

export interface DeviceCommand {
  id: string;
  device_id: string;
  command_id: string;
  command_type: string;
  command_payload?: string | null;
  requested_by?: string | null;
  execution_status: string;
  response_message?: string | null;
  created_at: string;
  acknowledged_at?: string | null;
}

export interface ThresholdConfig {
  id: string;
  company_id: string;
  metric: TelemetryMetric;
  critical_min: number;
  warning_min: number;
  warning_max: number;
  critical_max: number;
  unit: string;
  is_enabled: boolean;
  is_demo_value: boolean;
}

export interface AlertEvent {
  id: string;
  alert_id: string;
  event_type: AlertEventType;
  severity: AlertSeverity;
  actor_id?: string;
  details?: string;
  timestamp: string;
}

export interface Alert {
  id: string;
  company_id: string;
  farm_id: string;
  shed_id: string;
  section_id: string;
  metric: TelemetryMetric;
  source: TelemetrySource;
  severity: AlertSeverity;
  status: AlertStatus;
  trigger_value: number;
  current_value: number;
  unit: string;
  triggered_at: string;
  last_triggered_at: string;
  acknowledged_at?: string;
  resolved_at?: string;
  events: AlertEvent[];
}

export interface InventoryItem {
  id: string;
  company_id: string;
  category: "FEED" | "MEDICINE";
  name: string;
  unit: string;
  reorder_threshold: number;
  description?: string;
  is_active: boolean;
  available_stock: number;
}

export interface DispatchItem {
  id: string;
  item_id: string;
  batch_id?: string;
  dispatched_quantity: number;
}

export interface Dispatch {
  id: string;
  company_id: string;
  dispatch_number: string;
  farm_id: string;
  created_by_id?: string;
  status: "DRAFT" | "DISPATCHED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "DISCREPANCY_REVIEW";
  dispatched_at: string;
  notes?: string;
  items: DispatchItem[];
}

export interface InventoryLedger {
  id: string;
  company_id: string;
  farm_id?: string;
  item_id: string;
  transaction_type: string;
  quantity_delta: number;
  reference_id?: string;
  reason: string;
  timestamp: string;
}

export type HealthCaseStatus = "ACTIVE" | "REPORT_GENERATED" | "RESOLVED" | "REFERRED_TO_VET";
export type HealthCaseSeverity = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
export type HealthMessageSender = "FARMER" | "ASSISTANT" | "SYSTEM";

export interface HealthMessage {
  id: string;
  case_id: string;
  sender_type: HealthMessageSender;
  message_text: string;
  image_data?: string | null;
  structured_data?: {
    symptoms?: string[];
    disease_candidate?: string;
    confidence?: number;
    severity?: string;
    immediate_actions?: string[];
    affordable_treatments?: Array<{
      name: string;
      dosage: string;
      cost_tier: string;
      availability: string;
    }>;
  } | null;
  created_at: string;
}

export interface HealthReport {
  id: string;
  case_id: string;
  report_number: string;
  summary: string;
  suspected_diseases: Array<{
    name: string;
    probability: number;
    rationale?: string;
  }>;
  clinical_observations: string[];
  differential_diagnoses: string[];
  immediate_actions: string[];
  affordable_treatments: Array<{
    name: string;
    dosage: string;
    cost_tier: string;
    availability: string;
  }>;
  antibiotic_stewardship_warning: string;
  veterinary_referral_criteria: string;
  estimated_risk_level: string;
  created_at: string;
}

export interface HealthCase {
  id: string;
  case_number: string;
  company_id: string;
  farm_id?: string | null;
  flock_id?: string | null;
  title: string;
  status: HealthCaseStatus;
  severity: HealthCaseSeverity;
  primary_diagnosis?: string | null;
  confidence_score?: number | null;
  symptoms_summary?: string | null;
  created_at: string;
  updated_at: string;
  messages?: HealthMessage[];
  report?: HealthReport | null;
}
