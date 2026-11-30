import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_case_lifecycle_and_ai_consultation(
    client: AsyncClient,
    seed_test_data,
):
    # Log in as Company Admin
    login_admin = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {login_admin.json()['access_token']}"}

    farm_a_id = seed_test_data["farm_a"].id
    flock_a_id = seed_test_data["flock_a"].id

    # 1. Create a new Health Case with initial symptoms
    case_payload = {
        "title": "Suspected Bloody Droppings in Shed 1",
        "farm_id": farm_a_id,
        "flock_id": flock_a_id,
        "initial_message": "Several 4-week-old broilers have bloody mucoid droppings and ruffled feathers.",
        "symptoms": ["Bloody Droppings", "Ruffled Feathers", "Lethargy"],
    }
    res = await client.post(
        "/api/v1/health-assistant/cases",
        json=case_payload,
        headers=admin_headers,
    )
    assert res.status_code == 201
    case_data = res.json()
    case_id = case_data["id"]
    assert case_data["case_number"].startswith("CASE-")
    assert case_data["status"] == "ACTIVE"
    assert "Coccidiosis" in (case_data["primary_diagnosis"] or "")
    assert len(case_data["messages"]) == 2  # 1 farmer, 1 AI assistant
    assert case_data["messages"][0]["sender_type"] == "FARMER"
    assert case_data["messages"][1]["sender_type"] == "ASSISTANT"

    # 2. Send follow-up message with image data (simulated camera capture)
    follow_up_payload = {
        "message_text": "Here is a close-up photo of the droppings and huddled birds. Mortality is 12 birds today.",
        "image_data": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP...",
        "symptoms": ["Huddled Posture", "Water Refusal"],
    }
    msg_res = await client.post(
        f"/api/v1/health-assistant/cases/{case_id}/messages",
        json=follow_up_payload,
        headers=admin_headers,
    )
    assert msg_res.status_code == 200
    updated_case = msg_res.json()
    assert len(updated_case["messages"]) == 4  # 2 farmer, 2 AI assistant
    latest_reply = updated_case["messages"][-1]
    assert "Immediate Biosecurity Actions" in latest_reply["message_text"]

    # 3. Generate Structured Veterinary Report
    rep_res = await client.post(
        f"/api/v1/health-assistant/cases/{case_id}/generate-report",
        headers=admin_headers,
    )
    assert rep_res.status_code == 200
    report_data = rep_res.json()
    assert report_data["report_number"].startswith("VET-")
    assert len(report_data["suspected_diseases"]) > 0
    assert len(report_data["immediate_actions"]) > 0
    assert len(report_data["affordable_treatments"]) > 0
    assert "antibiotic" in report_data["antibiotic_stewardship_warning"].lower()

    # 4. Resolve the case
    resolve_res = await client.post(
        f"/api/v1/health-assistant/cases/{case_id}/resolve",
        headers=admin_headers,
    )
    assert resolve_res.status_code == 200
    resolved_case = resolve_res.json()
    assert resolved_case["status"] == "RESOLVED"


@pytest.mark.asyncio
async def test_health_case_list_and_tenancy(
    client: AsyncClient,
    seed_test_data,
):
    # Log in as Company A Admin
    login_admin_a = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    admin_a_headers = {"Authorization": f"Bearer {login_admin_a.json()['access_token']}"}

    # Log in as Company B Admin
    login_admin_b = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_b@test.local", "password": "TestPass123!"},
    )
    admin_b_headers = {"Authorization": f"Bearer {login_admin_b.json()['access_token']}"}

    # Create a case as Company A
    res = await client.post(
        "/api/v1/health-assistant/cases",
        json={"title": "Respiratory Wheezing in Grower Shed", "initial_message": "Birds are wheezing with swollen eyes."},
        headers=admin_a_headers,
    )
    assert res.status_code == 201
    created_id = res.json()["id"]

    # Company A Admin can list cases
    list_res_a = await client.get("/api/v1/health-assistant/cases", headers=admin_a_headers)
    assert list_res_a.status_code == 200
    cases_a = list_res_a.json()
    assert any(c["id"] == created_id for c in cases_a)

    # Company B Admin CANNOT see Company A's cases (multi-tenant boundary)
    list_res_b = await client.get("/api/v1/health-assistant/cases", headers=admin_b_headers)
    assert list_res_b.status_code == 200
    cases_b = list_res_b.json()
    assert not any(c["id"] == created_id for c in cases_b)


@pytest.mark.asyncio
async def test_multilingual_health_consultation_support(
    client: AsyncClient,
    seed_test_data,
):
    login_admin = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_a@test.local", "password": "TestPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {login_admin.json()['access_token']}"}

    # 1. Create a Bengali consultation case
    bn_case_payload = {
        "title": "মুরগির রক্ত আমাশয় লক্ষণ",
        "initial_message": "ব্রয়লার শেডে রক্তের মতো পাতলা পায়খানা ও মুরগিগুলো ঝিমাচ্ছে।",
        "language": "bn",
        "symptoms": ["Bloody Droppings", "Lethargy"],
    }
    bn_res = await client.post(
        "/api/v1/health-assistant/cases",
        json=bn_case_payload,
        headers=admin_headers,
    )
    assert bn_res.status_code == 201
    bn_case = bn_res.json()
    bn_case_id = bn_case["id"]
    bn_reply = bn_case["messages"][-1]["message_text"]
    # Verify Bengali medical sections are generated
    assert "জরুরি জৈব নিরাপত্তা পদক্ষেপ" in bn_reply or "কক্সিডিওসিস" in bn_reply or "চিকিৎসা" in bn_reply

    # 2. Send follow-up in Hindi
    hi_msg_payload = {
        "message_text": "मुर्गियों में सांस लेने में घरघराहट और आंखों में सूजन है।",
        "language": "hi",
        "symptoms": ["Swollen Head/Face", "Coughing/Sneezing"],
    }
    hi_res = await client.post(
        f"/api/v1/health-assistant/cases/{bn_case_id}/messages",
        json=hi_msg_payload,
        headers=admin_headers,
    )
    assert hi_res.status_code == 200
    hi_case = hi_res.json()
    hi_reply = hi_case["messages"][-1]["message_text"]
    # Verify Hindi medical sections are generated
    assert "तुरंत जैव-सुरक्षा उपाय" in hi_reply or "उपचार" in hi_reply or "दवा" in hi_reply

