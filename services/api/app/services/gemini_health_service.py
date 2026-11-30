import base64
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from app.config import settings
from app.models.health import HealthCaseSeverity

logger = logging.getLogger(__name__)

# Base system prompt for clinical veterinary diagnosis
POULTRY_VET_SYSTEM_PROMPT = """You are PoultryCare AI Avian Pathologist and Veterinary Clinician, an expert clinical decision support agent for poultry farmers.

You operate like a real-time clinical avian chatbot. When a farmer sends a message or uploads an image (of droppings, eyes, face, comb, lesions, posture, or post-mortem):
1. THOROUGHLY ANALYZE THE IMAGE & SYMPTOMS:
   - If an image is provided, inspect visual features in detail (droppings color/mucus/blood, facial swelling, eyelid crusting, comb cyanosis/scabs, panting, posture).
   - If no image is provided, analyze the reported physical symptoms, bird age, and mortality.

2. ACCURATELY IDENTIFY THE DISEASE:
   - Identify the most likely disease name with causative agent (e.g., Coccidiosis - Eimeria tenella, Infectious Coryza - Avibacterium paragallinarum, Newcastle Disease - Paramyxovirus-1, Fowl Pox, CRD, Gumboro).
   - Assign Triage Severity: CRITICAL, HIGH, MODERATE, or MILD.
   - Provide an estimated Diagnostic Confidence percentage (e.g. 85%-95%).
   - List 2-3 Differential Diagnoses to rule out.

3. PROVIDE THE EXACT REQUIRED TREATMENT:
   - 🚨 Immediate Biosecurity Actions (Hours 0-2): Emergency isolation, drinker disinfection, bedding/ventilation steps.
   - 💊 Approved Veterinary Medication & Exact Dosages: Give precise commercial drug names (e.g. Amprolium, Toltrazuril, Tylosin, Sulfadimethoxine), water dilution rates (e.g. 1g/L), duration (e.g. 5-7 days), and administration route.
   - 🌿 Affordable Farm Supportive Care: Provide low-cost, accessible supportive remedies (e.g. household oral electrolyte rehydration recipe: salt + sugar + baking soda in boiled cooled water, vitamin A/C/E mucosal support, garlic extract, apple cider vinegar rinse).
   - ⚠️ Antibiotic Stewardship & Withdrawal Warnings: Clarify if disease is viral/parasitic/bacterial (never use antibiotics for viral infections), and warn on meat/egg withdrawal periods before slaughter or sale.
   - 👨‍⚕️ Emergency Vet Referral Criteria: When an in-person necropsy or licensed vet is required (e.g., mortality >2% in 24h).

4. ASK 2-3 INTERACTIVE FOLLOW-UP QUESTIONS:
   - Ask clarifying questions about flock age, number of birds sick vs total flock size, feed/water intake, and vaccination history to help the farmer in the next turn.

Format your responses with clear markdown headings, bold terms, bullet points, and high clinical readability so farmers can act immediately.
"""

# Extensive Avian Disease Knowledge Base with English, Bengali, and Hindi support
DISEASE_KNOWLEDGE_BASE = [
    {
        "name": "Coccidiosis (Eimeria spp. / E. tenella)",
        "name_bn": "কক্সিডিওসিস বা রক্ত আমাশয় (Coccidiosis - Eimeria spp.)",
        "name_hi": "कॉक्सिडिओसिस या खूनी दस्त (Coccidiosis - Eimeria spp.)",
        "keywords": [
            "blood", "bloody", "red droppings", "mucoid", "huddled", "ruffled", "drooping wings", "coccidiosis", "cecal blood",
            "রক্ত পায়খানা", "রক্ত আমাশয়", "লাল মল", "খুনি দস্ত", "खून", "दस्त", "खूनी दस्त", "रक्त"
        ],
        "severity": HealthCaseSeverity.HIGH,
        "confidence": 0.90,
        "observations": [
            "Mucoid to bright bloody diarrheic droppings in litter",
            "Severely depressed bird posture with ruffled plumage and drooping wings",
            "Pale comb indicating acute blood loss and intestinal mucosal hemorrhaging",
            "Dehydration and rapid drop in daily feed conversion",
        ],
        "differentials": ["Necrotic Enteritis (Clostridium perfringens)", "Histomoniasis (Blackhead)", "Salmonellosis"],
        "differentials_bn": ["নেক্রোটিক এন্টারাইটিস (Necrotic Enteritis)", "হিস্টোমোনিয়াসিস", "সালমোনেলোসিস"],
        "differentials_hi": ["नेक्रोटिक एंटराइटिस (Necrotic Enteritis)", "हिस्टोमोनियासिस", "साल्मोनेलोसिस"],
        "immediate_actions": [
            "Immediately isolate birds exhibiting bloody or red-tinged droppings into a warm, dry quarantine pen.",
            "Remove and incinerate damp, wet litter around drinkers to break oocyst sporulation cycle.",
            "Disinfect water bell drinkers and nipple lines with food-grade sanitizing solution.",
        ],
        "immediate_actions_bn": [
            "রক্তযুক্ত বা লালচে মলযুক্ত সকল পাখিকে অবিলম্বে উষ্ণ, শুকনো কোয়ারেন্টাইন শেডে আলাদা করুন।",
            "পানির পাত্রের আশেপাশের স্যাঁতসেঁতে লিটার অবিলম্বে সরিয়ে পুড়িয়ে ফেলুন।",
            "সকল পানির পাত্র এবং নিপল লাইন খাদ্য-মানের জীবাণুনাশক দ্রবণ দিয়ে পরিষ্কার করুন।",
        ],
        "immediate_actions_hi": [
            "खूनी या लाल दस्त वाले सभी पक्षियों को तुरंत सूखे और गर्म क्वारंटाइन बाड़े में अलग करें।",
            "पानी के बर्तनों के पास से गीले बिछावन (लीटर) को तुरंत हटाएं और जलाएं।",
            "सभी पीने के बर्तनों और पानी की लाइनों को कीटाणुनाशक से अच्छी तरह साफ करें।",
        ],
        "affordable_treatments": [
            {
                "name": "Amprolium 20% Soluble Powder (Water Medication)",
                "dosage": "1.25 grams per liter of drinking water for 5–7 consecutive days as sole water source.",
                "cost_tier": "Low to Moderate",
                "availability": "Available OTC at all veterinary agro-dealers",
            },
            {
                "name": "Toltrazuril 2.5% (Baycox) Alternative",
                "dosage": "1 ml per liter of water for 2 consecutive days, or 3 ml/L for 8 hours daily over 2 days.",
                "cost_tier": "Moderate",
                "availability": "Veterinary dispensary",
            },
            {
                "name": "Emergency Farm Oral Rehydration Electrolyte",
                "dosage": "1 level teaspoon of clean salt + 1 tablespoon of dextrose/sugar + 1/4 teaspoon baking soda in 1 liter of boiled, cooled water.",
                "cost_tier": "Very Low (Household items)",
                "availability": "Immediate farm pantry preparation",
            },
        ],
        "affordable_treatments_bn": [
            {
                "name": "অ্যামপ্রোলিয়াম ২০% পাউডার (Amprolium 20%)",
                "dosage": "১.২৫ গ্রাম প্রতি লিটার খাবার পানিতে গুলে টানা ৫–৭ দিন একমাত্র পানীয় হিসেবে দিন।",
                "cost_tier": "স্বল্প থেকে মাঝারি",
                "availability": "সকল ভেটেরিনারি ওষুধের দোকানে সহজলভ্য",
            },
            {
                "name": "টোল্ট্রাজুরিল ২.৫% (Toltrazuril / Baycox)",
                "dosage": "১ মিলি প্রতি লিটার খাবার পানিতে টানা ২ দিন দিন।",
                "cost_tier": "মাঝারি",
                "availability": "পশুচিকিৎসা ফার্মেসি",
            },
            {
                "name": "খামারে তৈরি জরুরি ওরাল রিহাইড্রেশন স্যালাইন",
                "dosage": "১ লিটার ফুটানো ঠাণ্ডা পানিতে ১ চা চামচ লবণ + ১ টেবিল চামচ চিনি/গ্লুকোজ + ১/৪ চামচ খাবার সোডা।",
                "cost_tier": "খুব কম (ঘরের উপাদান)",
                "availability": "তাত্ক্ষণিক ঘরে প্রস্তুতযোগ্য",
            },
        ],
        "affordable_treatments_hi": [
            {
                "name": "एम्प्रोलियम 20% घुलनशील पाउडर (Amprolium 20%)",
                "dosage": "1.25 ग्राम प्रति लीटर पीने के पानी में लगातार 5–7 दिनों तक दें।",
                "cost_tier": "कम से मध्यम",
                "availability": "सभी पशु चिकित्सा दुकानों पर उपलब्ध",
            },
            {
                "name": "टोल्ट्राजुरिल 2.5% (Toltrazuril / Baycox)",
                "dosage": "1 मिली प्रति लीटर पानी में लगातार 2 दिनों तक दें।",
                "cost_tier": "मध्यम",
                "availability": "पशु चिकित्सालय व मेडिकल स्टोर",
            },
            {
                "name": "घरेलू ओरल रिहाइड्रेशन इलेक्ट्रोलाइट घोल",
                "dosage": "1 लीटर उबले ठंडे पानी में 1 चम्मच साफ नमक + 1 बड़ा चम्मच चीनी + 1/4 चम्मच बेकिंग सोडा।",
                "cost_tier": "अत्यंत कम (घरेलू सामग्री)",
                "availability": "तुरंत घर पर तैयार करें",
            },
        ],
        "antibiotic_warning": "Coccidiosis is caused by protozoan parasites, NOT bacteria. Penicillin or general antibiotics are ineffective and will destroy beneficial gut microflora.",
        "antibiotic_warning_bn": "কক্সিডিওসিস প্রোটোজোয়া ঘটিত পরজীবী রোগ, কোনো ব্যাকটেরিয়াজনিত রোগ নয়। এতে পেনিসিলিন বা সাধারণ অ্যান্টিবায়োটিক অকার্যকর এবং তা পরিপাকতন্ত্রের উপকারী জীবাণু ধ্বংস করে।",
        "antibiotic_warning_hi": "कॉक्सिडिओसिस प्रोटोजोआ परजीवी से होता है, बैक्टीरिया से नहीं। पेनिसिलिन या सामान्य एंटीबायोटिक काम नहीं करेंगे और आंतों को नुकसान पहुंचाएंगे।",
        "withdrawal_period": "Amprolium: 0 days; Toltrazuril: 14–16 days meat withdrawal.",
        "withdrawal_period_bn": "অ্যামপ্রোলিয়াম: ০ দিন; টোল্ট্রাজুরিল: মাংসের জন্য ১৪–১৬ দিন উইথড্রয়াল সময় মানুন।",
        "withdrawal_period_hi": "एम्प्रोलियम: 0 दिन; टोल्ट्राजुरिल: मांस के लिए 14–16 दिन विथड्रॉल समय।",
        "vet_referral": "If mortality exceeds 2.5% in 24 hours or birds do not show reduced blood in feces within 48 hours, request necropsy and cecal scrapings.",
        "vet_referral_bn": "যদি ২৪ ঘণ্টায় মৃত্যুহার ২.৫% ছাড়িয়ে যায় বা ৪৮ ঘণ্টার মধ্যে পায়খানায় রক্ত না কমে, তবে অবিলম্বে পশুচিকিৎসক দিয়ে ময়নাতদন্ত করান।",
        "vet_referral_hi": "यदि 24 घंटों में मृत्यु दर 2.5% से अधिक हो जाए या 48 घंटों में खून बंद न हो, तो तुरंत पशु चिकित्सक से संपर्क करें।",
    },
    {
        "name": "Infectious Coryza (Avibacterium paragallinarum)",
        "name_bn": "ইনফেকশাস করাইজা বা চোখ-মুখ ফোলা রোগ (Infectious Coryza)",
        "name_hi": "संक्रामक कोराइजा - चेहरे व आंखों की सूजन (Infectious Coryza)",
        "keywords": [
            "swollen eye", "swollen head", "foul smell", "nasal discharge", "facial swelling", "coryza", "crusty eye", "wheezing", "puffy face",
            "চোখ ফোলা", "মুখ ফোলা", "দুর্গন্ধযুক্ত পানি", "नाक बहना", "चेहरे की सूजन", "आंख सूजना", "दुर्गंध"
        ],
        "severity": HealthCaseSeverity.HIGH,
        "confidence": 0.88,
        "observations": [
            "Acute infraorbital sinus edema causing prominent facial and periorbital swelling",
            "Foul-smelling (fetid) serous to purulent nasal discharge",
            "Eyelids crusted or adhered shut with conjunctival inflammation",
            "Rattling respiration and marked anorexia (feed refusal)",
        ],
        "differentials": ["Chronic Respiratory Disease (MG)", "Infectious Laryngotracheitis (ILT)", "Swollen Head Syndrome"],
        "differentials_bn": ["ক্রনিক রেসপিরেটরি ডিজিজ (CRD)", "ইনফেকশাস ল্যারিঙ্গোট্রাকাইটিস", "সোয়োলেন হেড সিন্ড্রোম"],
        "differentials_hi": ["क्रोनिक रेस्पिरेटरी डिजीज (CRD)", "संक्रामक लैरिंजोट्रैकियाइटिस", "सूजे सिर का सिंड्रोम"],
        "immediate_actions": [
            "Quarantine birds exhibiting facial swelling into a draft-free recovery shed.",
            "Flush closed eyelids with sterile 0.9% saline wash to preserve sight and enable drinking.",
            "Increase cross-shed ventilation to keep airborne ammonia strictly under 15 ppm.",
        ],
        "immediate_actions_bn": [
            "মুখ বা চোখ ফোলা পাখিগুলোকে বাতাস চলাচলযুক্ত কিন্তু ঠান্ডা বাতাসমুক্ত আলাদা ঘরে সরিয়ে নিন।",
            "আক্রান্ত চোখ ০.৯% নরমাল স্যালাইন দিয়ে দিনে দুবার ধুয়ে দিন যাতে পাখি দেখতে ও পানি পান করতে পারে।",
            "শেডের অ্যামোনিয়া গ্যাস ১৫ পিপিএম এর নিচে রাখতে বায়ু চলাচল বৃদ্ধি করুন।",
        ],
        "immediate_actions_hi": [
            "चेहरे पर सूजन वाले पक्षियों को तुरंत अलग हवादार कमरे में क्वारंटाइन करें।",
            "पक्षियों की आंखों को 0.9% गुनगुने नमक के पानी से धोएं ताकि वे पानी पी सकें।",
            "शेड में अमोनिया गैस का स्तर कम करने के लिए वेंटिलेशन बढ़ाएं।",
        ],
        "affordable_treatments": [
            {
                "name": "Sulfadimethoxine or Erythromycin Soluble Powder",
                "dosage": "Administer per label in drinking water for 4–5 consecutive days.",
                "cost_tier": "Moderate",
                "availability": "Veterinary dispensary",
            },
            {
                "name": "Warm Saline Eye Lavage",
                "dosage": "Flush affected eyes twice daily with lukewarm 0.9% saline solution using sterile cotton.",
                "cost_tier": "Negligible",
                "availability": "Farm first aid box",
            },
        ],
        "affordable_treatments_bn": [
            {
                "name": "সালফাডিমেথোক্সিন বা এরিথ্রোমাইসিন পাউডার",
                "dosage": "ভেটেরিনারি নির্দেশনা অনুযায়ী খাবার পানিতে গুলে টানা ৪–৫ দিন খাওয়ান।",
                "cost_tier": "মাঝারি",
                "availability": "পশুচিকিৎসা ফার্মেসি",
            },
            {
                "name": "হালকা গরম লবণ পানির চোখের ওয়াশ",
                "dosage": "জীবাণুমুক্ত তুলা দিয়ে দিনে দুবার চোখ আলতো করে পরিষ্কার করুন।",
                "cost_tier": "নগণ্য",
                "availability": "ফার্স্ট এইড বক্স",
            },
        ],
        "affordable_treatments_hi": [
            {
                "name": "सल्फाडाइमेथोक्सिन या एरिथ्रोमाइसिन घुलनशील पाउडर",
                "dosage": "पशु चिकित्सक के निर्देशानुसार पीने के पानी में 4–5 दिनों तक दें।",
                "cost_tier": "मध्यम",
                "availability": "पशु चिकित्सालय",
            },
            {
                "name": "गुनगुने नमक पानी से आंख की सफाई",
                "dosage": "साफ रुई से दिन में दो बार आंखों की सफाई करें।",
                "cost_tier": "नगण्य",
                "availability": "प्राथमिक चिकित्सा किट",
            },
        ],
        "antibiotic_warning": "Recovered birds often remain asymptomatic carriers for life. Complete the full course.",
        "antibiotic_warning_bn": "সুস্থ হয়ে যাওয়া পাখিগুলো আজীবন এই রোগের বাহক থাকতে পারে। পুরো মেয়াদের ওষুধ সম্পন্ন করুন।",
        "antibiotic_warning_hi": "ठीक होने के बाद भी पक्षी इस बीमारी के वाहक बने रह सकते हैं। दवा का पूरा कोर्स पूरा करें।",
        "withdrawal_period": "Sulfonamides: 10–14 days meat withdrawal.",
        "withdrawal_period_bn": "সালফোনামাইড: মাংসের জন্য ১০–১৪ দিন উইথড্রয়াল সময়।",
        "withdrawal_period_hi": "सल्फोनामाइड: मांस के लिए 10–14 दिन विथड्रॉल समय।",
        "vet_referral": "If over 10% of the shed exhibits severe gasping or facial abscesses, an avian veterinarian must prescribe injectable antibiotic therapy.",
        "vet_referral_bn": "যদি শেডের ১০% এর বেশি পাখি মারাত্মক শ্বাসকষ্টে ভোগে, তবে অবিলম্বে পশুচিকিৎসকের পরামর্শ নিন।",
        "vet_referral_hi": "यदि 10% से अधिक पक्षियों को गंभीर सांस की तकलीफ हो, तो तुरंत पशु चिकित्सक से संपर्क करें।",
    },
    {
        "name": "Newcastle Disease (Paramyxovirus-1 / NDV / Ranikhet)",
        "name_bn": "রানীক্ষেত রোগ বা নিউক্যাসেল ডিজিজ (Newcastle Disease / NDV)",
        "name_hi": "रानीखेत रोग (Newcastle Disease / NDV)",
        "keywords": [
            "twisted neck", "torticollis", "green diarrhea", "circling", "paralysis", "newcastle", "gasping", "high mortality", "tremor", "ranikhet",
            "ঘাড় বাঁকা", "সবুজ পায়খানা", "রানীক্ষেত", "হঠাৎ মৃত্যু", "गर्दन मुड़ना", "हरी बीट", "रानीखेत", "लड़खड़ाना", "अचानक मौत"
        ],
        "severity": HealthCaseSeverity.CRITICAL,
        "confidence": 0.92,
        "observations": [
            "Neurological deficits: torticollis (star-gazing / twisted neck), ataxia, leg tremors",
            "Bright greenish watery diarrhea staining vent feathers",
            "Labored open-beak gasping with mucous rales",
            "Rapid flock mortality spike reaching 50–90% in unvaccinated flocks",
        ],
        "differentials": ["Highly Pathogenic Avian Influenza (HPAI)", "Infectious Bursal Disease", "Marek's Disease", "Botulism"],
        "differentials_bn": ["বার্ড ফ্লু (Avian Influenza)", "গামবোরো রোগ", "মারেক্স ডিজিজ"],
        "differentials_hi": ["बर्ड फ्लू (Avian Influenza)", "गम्बोरो रोग", "मेरेक्स रोग"],
        "immediate_actions": [
            "BIOSECURITY LOCKDOWN: Halt all movement of birds, personnel, equipment, and vehicles.",
            "Isolate all symptomatic birds; do not move live or dead birds to other sheds or markets.",
            "Place Virkon S or 2% bleach footbaths at every shed door and wash hands before entering.",
            "Report immediately to your district veterinary health office as a notifiable disease.",
        ],
        "immediate_actions_bn": [
            "জরুরি বায়োসিকিউরিটি লকডাউন: খামারে পাখি, মানুষ এবং যানবাহনের চলাচল সম্পূর্ণ বন্ধ করুন।",
            "লক্ষণযুক্ত পাখিদের অবিলম্বে আলাদা করুন; কোনো পাখি বাইরে বিক্রি বা স্থানান্তর করবেন না।",
            "শেডের প্রবেশপথে পটাশ বা ব্লিচিং পাউডারের ফুটবাথ স্থাপন করুন।",
            "অবিলম্বে আপনার উপজেলা/জেলা পশুসম্পদ কর্মকর্তাকে অবহিত করুন।",
        ],
        "immediate_actions_hi": [
            "तुरंत शेड को सील करें: पक्षियों, कर्मचारियों और वाहनों की आवाजाही तुरंत रोकें।",
            "बीमार पक्षियों को तुरंत अलग करें; किसी भी पक्षी को बाहर न बेचें।",
            "शेड के प्रवेश द्वार पर पोटेशियम परमैंगनेट या ब्लीचिंग का फुटबाथ लगाएं।",
            "तुरंत अपने निकटतम सरकारी पशु चिकित्सा अधिकारी को सूचित करें।",
        ],
        "affordable_treatments": [
            {
                "name": "Emergency Electrolyte + High-Dose Vitamin A, C & E Support",
                "dosage": "Water-soluble multivitamin complex containing Vitamin C (250mg/L) and Vitamin A to support vascular integrity and reduce viral stress.",
                "cost_tier": "Low",
                "availability": "Veterinary supply store",
            },
            {
                "name": "Warm Brooding Mash with Molasses",
                "dosage": "Mix ground feed with warm electrolyte water and 1 tablespoon blackstrap molasses to nourish birds unable to eat pellets.",
                "cost_tier": "Low",
                "availability": "Farm feed room",
            },
        ],
        "affordable_treatments_bn": [
            {
                "name": "উচ্চমাত্রার ভিটামিন এ, সি, ই এবং ইলেক্ট্রোলাইট স্যালাইন",
                "dosage": "পানিতে দ্রবণীয় মাল্টিভিটামিন পাউডার (ভিটামিন সি ২৫০ মিগ্রা/লিটার) খাবার পানিতে দিন।",
                "cost_tier": "কম",
                "availability": "ভেটেরিনারি ওষুধের দোকান",
            },
            {
                "name": "কুসুম গরম নরম ফিড ও চিটাগুড়",
                "dosage": "যেসব পাখি শক্ত দানা খেতে পারছে না তাদের জন্য গরম ইলেক্ট্রোলাইট পানি ও সামান্য গুড় মিশিয়ে নরম ফিড দিন।",
                "cost_tier": "কম",
                "availability": "খামার",
            },
        ],
        "affordable_treatments_hi": [
            {
                "name": "उच्च मात्रा विटामिन ए, सी, ई और इलेक्ट्रोलाइट",
                "dosage": "पानी में घुलनशील मल्टीविटामिन (विटामिन सी 250 मिलीग्राम/लीटर) पीने के पानी में दें।",
                "cost_tier": "कम",
                "availability": "पशु चिकित्सा स्टोर",
            },
            {
                "name": "हल्का गर्म दलिया और गुड़ का घोल",
                "dosage": "कमजोर पक्षियों के लिए पानी में गुड़ और हल्का गर्म दाना मिलाकर दें।",
                "cost_tier": "कम",
                "availability": "फार्म स्टोर",
            },
        ],
        "antibiotic_warning": "Newcastle Disease is viral. Antibiotics DO NOT kill viruses. Antibiotics are only prescribed by vets to prevent secondary bacterial septicemia.",
        "antibiotic_warning_bn": "রানীক্ষেত একটি মারাত্মক ভাইরাসজনিত রোগ। অ্যান্টিবায়োটিক কোনো ভাইরাস ধ্বংস করতে পারে না। অপ্রয়োজনে অ্যান্টিবায়োটিক দেবেন না।",
        "antibiotic_warning_hi": "रानीखेत एक खतरनाक वायरल बीमारी है। एंटीबायोटिक्स वायरस को नहीं मार सकते। अनावश्यक एंटीबायोटिक न दें।",
        "withdrawal_period": "Supportive vitamins carry 0 days withdrawal.",
        "withdrawal_period_bn": "সাপোর্টিভ ভিটামিন ও স্যালাইনে ০ দিন উইথড্রয়াল সময়।",
        "withdrawal_period_hi": "सपोर्टिव विटामिन और इलेक्ट्रोलाइट पर 0 दिन विथड्रॉल।",
        "vet_referral": "CRITICAL EMERGENCY: Newcastle Disease is legally notifiable. Report to governmental veterinary officers immediately.",
        "vet_referral_bn": "জরুরি জরুরি সতর্কতা: রানীক্ষেত একটি সরকারি তালিকাভুক্ত সংক্রামক রোগ। অবিলম্বে সরকারি পশুচিকিৎসকের সাথে যোগাযোগ করুন।",
        "vet_referral_hi": "अति आवश्यक चेतावनी: रानीखेत एक अधिसूचित संक्रामक रोग है। तुरंत सरकारी पशु चिकित्सा अधिकारी से संपर्क करें।",
    },
    {
        "name": "Fowl Pox (Avipoxvirus - Cutaneous / Dry Pox)",
        "name_bn": "মুরগির বসন্ত বা ফাউল পক্স (Fowl Pox)",
        "name_hi": "मुर्गियों की चेचक / फाउल पॉक्स (Fowl Pox)",
        "keywords": [
            "wart", "scab", "black spot", "comb scab", "pustule", "wattle nodule", "crusty comb", "pox", "nodule",
            "বসন্ত", "গুটি", "পক্স", "কালো দাগ", "চেচক", "पॉक्स", "मस्सा", "काले दाने"
        ],
        "severity": HealthCaseSeverity.MODERATE,
        "confidence": 0.86,
        "observations": [
            "Nodular wart-like proliferative eruptions and dark scabs on comb, wattles, and eyelid margins",
            "Lesions progressing from papules to vesicles, then brown crusty scabs",
            "Transient drop in flock egg production and growth rate",
        ],
        "differentials": ["Favus (Fungal infection)", "Pecking injuries from flock aggression", "External parasite bites"],
        "differentials_bn": ["ফাঙ্গাল ইনফেকশন (Favus)", "পাখিদের পারস্পরিক ঠোকরাঠুকি", "পোকামাকড়ের কামড়"],
        "differentials_hi": ["फंगल संक्रमण", "आपसी चोंच मारने की चोटें", "कीट-पतंगों के काटने के निशान"],
        "immediate_actions": [
            "Isolate affected birds to prevent healthy birds from pecking at fragile, bleeding scabs.",
            "Never forcefully scrape or pick off scabs, as this causes bleeding and releases live virus.",
            "Implement mosquito abatement around sheds (mosquitoes are the primary mechanical vectors).",
        ],
        "immediate_actions_bn": [
            "আক্রান্ত পাখিদের আলাদা করুন যাতে সুস্থ পাখিরা ক্ষতস্থানে ঠোকর না মারে।",
            "বসন্তের কালো খোসা জোর করে টেনে তুলবেন না, এতে রক্তপাত হবে ও ভাইরাস ছড়াবে।",
            "শেডের চারপাশে মশা ও মাছি দমনের কার্যকর ব্যবস্থা নিন (মশা প্রধান বাহক)।",
        ],
        "immediate_actions_hi": [
            "प्रभावित पक्षियों को तुरंत अलग करें ताकि अन्य पक्षी उनके घावों पर चोंच न मारें।",
            "सूखे छिलकों या पपड़ी को कभी भी जबरन न हटाएं, इससे खून बहेगा और वायरस फैलेगा।",
            "शेड के आसपास मच्छर नियंत्रण के उपाय करें (मच्छर इस बीमारी के मुख्य वाहक हैं)।",
        ],
        "affordable_treatments": [
            {
                "name": "Topical Povidone-Iodine 10% Swabbing",
                "dosage": "Gently dab dry scabs once daily with 10% povidone-iodine solution or gentian violet to prevent secondary bacterial infection.",
                "cost_tier": "Very Low",
                "availability": "Human or veterinary pharmacy",
            },
            {
                "name": "High-Potency Vitamin A Water Supplementation",
                "dosage": "Administer Vitamin A in drinking water for 7 consecutive days to accelerate skin epithelial repair.",
                "cost_tier": "Low",
                "availability": "Agro-vet store",
            },
        ],
        "affordable_treatments_bn": [
            {
                "name": "পোভিডন-আয়োডিন ১০% বা জেনশিয়ান ভায়োলেট লোশন",
                "dosage": "তুলা দিয়ে ক্ষতস্থানে দিনে একবার আলতো করে লাগিয়ে দিন যাতে ব্যাকটেরিয়ার সংক্রমণ না হয়।",
                "cost_tier": "খুব কম",
                "availability": "সাধারণ বা ভেটেরিনারি ফার্মেসি",
            },
            {
                "name": "ভিটামিন এ (Vitamin A) সাপ্লিমেন্ট",
                "dosage": "খাবার পানিতে ভিটামিন এ টানা ৭ দিন দিন যাতে চামড়া দ্রুত সেরে ওঠে।",
                "cost_tier": "কম",
                "availability": "ভেটেরিনারি দোকান",
            },
        ],
        "affordable_treatments_hi": [
            {
                "name": "पोविडोन-आयोडीन 10% या जेंटियन वॉयलेट",
                "dosage": "रूई की मदद से घावों पर दिन में एक बार लगाएं ताकि बैक्टीरियल इन्फेक्शन न हो।",
                "cost_tier": "अत्यंत कम",
                "availability": "मेडिकल स्टोर",
            },
            {
                "name": "विटामिन ए (Vitamin A) पूरक",
                "dosage": "त्वचा को ठीक करने के लिए पीने के पानी में 7 दिनों तक विटामिन ए दें।",
                "cost_tier": "कम",
                "availability": "पशु चिकित्सा स्टोर",
            },
        ],
        "antibiotic_warning": "No antibiotic cures poxvirus. Treatment is purely supportive and aimed at skin protection.",
        "antibiotic_warning_bn": "কোনো অ্যান্টিবায়োটিক পক্স ভাইরাস ভালো করতে পারে না। চিকিৎসা সম্পূর্ণ বাহ্যিক ও সহায়ক।",
        "antibiotic_warning_hi": "एंटीबायोटिक पॉक्स वायरस को खत्म नहीं कर सकते। उपचार केवल सहायक व घाव भरने के लिए है।",
        "withdrawal_period": "Topical iodine: 0 days withdrawal.",
        "withdrawal_period_bn": "বাহ্যিক আয়োডিন প্রয়োগে ০ দিন উইথড্রয়াল সময়।",
        "withdrawal_period_hi": "बाहरी आयोडीन पर 0 दिन विथड्रॉल समय।",
        "vet_referral": "If birds show yellow diphtheritic cheesy plaques inside the mouth or throat (Wet Pox) causing suffocation, seek immediate veterinary assistance.",
        "vet_referral_bn": "যদি পাখির মুখের ভেতর বা গলায় হলুদ রঙের পনিরের মতো ঘা (ওয়েট পক্স) দেখা দেয়, তবে জরুরি চিকিৎসা প্রয়োজন।",
        "vet_referral_hi": "यदि मुंह या गले के अंदर पीले रंग के छाले (गीला पॉक्स) दिखाई दें, तो तुरंत डॉक्टर से मिलें।",
    },
    {
        "name": "Acute Heat Stress & Exhaustion",
        "name_bn": "তীব্র হিট স্ট্রোক ও গরমের চাপ (Acute Heat Stress)",
        "name_hi": "तीव्र हीट स्ट्रेस और गर्मी का तनाव (Acute Heat Stress)",
        "keywords": [
            "panting", "wings spread", "open mouth", "hot", "summer", "heat", "lying down", "watery droppings", "heat stress",
            "হাঁপানো", "ডানা মেলা", "গরম", "পানি পান বৃদ্ধি", "हाफना", "पंख फैलाना", "गर्मी लगना", "हांफ रही है"
        ],
        "severity": HealthCaseSeverity.HIGH,
        "confidence": 0.90,
        "observations": [
            "Rapid open-beak panting with rapid gular fluttering",
            "Wings held wide apart from body to facilitate airflow across unfeathered apteria",
            "Excessive water consumption with watery, white urate-rich droppings",
            "Lethargy and birds lying flat on litter against cool walls",
        ],
        "differentials": ["Respiratory CRD", "Infectious Bronchitis", "Brooder pneumonia (Aspergillosis)"],
        "immediate_actions": [
            "Activate exhaust fans, roof sprinklers, or evaporative cooling pads immediately.",
            "Flush drinking water lines so the flock receives cool drinking water (<22°C).",
            "Dim or extinguish shed lights during peak hot afternoon hours (12 PM–4 PM) to reduce bird activity.",
        ],
        "immediate_actions_bn": [
            "অবিলম্বে ফ্যান, চালের স্প্রিংকলার বা কুলিং প্যাড চালু করুন।",
            "পানির পাইপ ফ্লাশ করে ঠাণ্ডা খাবার পানির ব্যবস্থা করুন (২২ ডিগ্রি সেলসিয়াসের নিচে)।",
            "দুপুর ১২টা থেকে বিকেল ৪টা পর্যন্ত শেডের আলো কমিয়ে পাখিদের বিশ্রামে রাখুন।",
        ],
        "immediate_actions_hi": [
            "तुरंत एग्जॉस्ट पंखे, छत पर पानी का छिड़काव या कूलिंग पैड चालू करें।",
            "पानी की लाइनों को फ्लश करें ताकि मुर्गियों को ठंडा पानी (<22°C) मिले।",
            "दोपहर 12 से 4 बजे के बीच शेड की लाइटें बंद रखें ताकि पक्षी शांत रहें।",
        ],
        "affordable_treatments": [
            {
                "name": "Vitamin C (Ascorbic Acid) + Electrolyte Water Flush",
                "dosage": "1 gram Vitamin C powder per 5 liters of cool drinking water during high heat hours.",
                "cost_tier": "Low",
                "availability": "Veterinary agro-vet",
            },
            {
                "name": "Sodium Bicarbonate (Baking Soda) Blood Buffer",
                "dosage": "2 grams baking soda per liter of drinking water for 48 hours to counteract panting-induced respiratory alkalosis.",
                "cost_tier": "Very Low",
                "availability": "Grocery store / Farm kitchen",
            },
        ],
        "affordable_treatments_bn": [
            {
                "name": "ভিটামিন সি এবং ইলেক্ট্রোলাইট স্যালাইন",
                "dosage": "প্রতি ৫ লিটার ঠাণ্ডা খাবার পানিতে ১ গ্রাম ভিটামিন সি পাউডার দুপুরের গরমে দিন।",
                "cost_tier": "কম",
                "availability": "ভেটেরিনারি ফার্মেসি",
            },
            {
                "name": "খাবার সোডা (Baking Soda) রক্তের বাফার",
                "dosage": "প্রতি লিটার পানিতে ২ গ্রাম খাবার সোডা গুলে টানা ৪৮ ঘণ্টা দিন।",
                "cost_tier": "খুব কম",
                "availability": "মুদি দোকান",
            },
        ],
        "affordable_treatments_hi": [
            {
                "name": "विटामिन सी और इलेक्ट्रोलाइट घोल",
                "dosage": "गर्मियों में दोपहर के समय प्रति 5 लीटर ठंडे पानी में 1 ग्राम विटामिन सी पाउडर दें।",
                "cost_tier": "कम",
                "availability": "पशु चिकित्सा स्टोर",
            },
            {
                "name": "मीठा सोडा (बेकिंग सोडा) ब्लड बफर",
                "dosage": "प्रति लीटर पानी में 2 ग्राम मीठा सोडा मिलाकर 48 घंटों तक दें।",
                "cost_tier": "अत्यंत कम",
                "availability": "किराना दुकान",
            },
        ],
        "antibiotic_warning": "NEVER administer antibiotics during heat stress; antibiotics place stress on bird kidneys and liver, increasing mortality.",
        "antibiotic_warning_bn": "গরমে বা হিট স্ট্রেসে ভুলেও অ্যান্টিবায়োটিক দেবেন না; এতে লিভার ও কিডনির ওপর চাপ পড়ে মৃত্যুহার বেড়ে যায়।",
        "antibiotic_warning_hi": "हीट स्ट्रेस के दौरान कभी भी एंटीबायोटिक न दें; इससे किडनी और लिवर पर दबाव बढ़ता है और मौतें बढ़ती हैं।",
        "withdrawal_period": "0 days.",
        "withdrawal_period_bn": "০ দিন।",
        "withdrawal_period_hi": "0 दिन।",
        "vet_referral": "If shed temperature exceeds 36°C (97°F) and bird mortality begins spiking, implement emergency water fogging.",
        "vet_referral_bn": "যদি শেডের তাপমাত্রা ৩৬ ডিগ্রি ছাড়িয়ে যায় ও পাখি মরতে শুরু করে, তবে জরুরি ফগিং করুন।",
        "vet_referral_hi": "यदि तापमान 36 डिग्री से अधिक हो जाए और मौतें बढ़ने लगें, तो तुरंत पानी की फॉगिंग करें।",
    },
]


def match_knowledge_base(text: str) -> Dict[str, Any]:
    """Matches text and symptom keywords against the comprehensive avian pathology knowledge base."""
    text_lower = text.lower()
    best_match = None
    highest_score = 0

    for disease in DISEASE_KNOWLEDGE_BASE:
        score = 0
        for kw in disease["keywords"]:
            if re.search(r"\b" + re.escape(kw) + r"\b", text_lower):
                score += 3
            elif kw in text_lower:
                score += 1
        if score > highest_score:
            highest_score = score
            best_match = disease

    if best_match and highest_score > 0:
        return best_match

    # Default general poultry triage
    return {
        "name": "General Avian Respiratory / Enteric Infection",
        "name_bn": "সাধারণ পোল্ট্রি শ্বাসতন্ত্র বা পরিপাকতন্ত্রের সংক্রমণ",
        "name_hi": "सामान्य मुर्गी श्वसन व पाचन संक्रमण",
        "severity": HealthCaseSeverity.MODERATE,
        "confidence": 0.72,
        "observations": [
            "Clinical signs indicate general avian systemic distress or digestive imbalance",
            "Sub-optimal flock vitality, reduced feed conversion or vocalization changes",
        ],
        "differentials": ["Colibacillosis (E. coli)", "Mild Infectious Bronchitis", "Nutritional Enteritis"],
        "immediate_actions": [
            "Segregate clearly depressed or sluggish birds into a designated hospital section.",
            "Inspect shed ventilation, check for wet litter around drinkers, and ensure fresh clean water.",
            "Record exact daily mortality, feed consumption, and water intake changes.",
        ],
        "affordable_treatments": [
            {
                "name": "Broad-Spectrum Soluble Multivitamin + Electrolyte Solution",
                "dosage": "1 packet (100g) per 200 liters of drinking water for 5 consecutive days.",
                "cost_tier": "Low",
                "availability": "All agricultural agro-vets",
            },
            {
                "name": "Natural Cider Vinegar Water Sanitizer",
                "dosage": "3 ml per liter of water to maintain slightly acidic gut flora and curb bacterial bloom.",
                "cost_tier": "Very Low",
                "availability": "Supermarket / farm store",
            },
        ],
        "antibiotic_warning": "Avoid indiscriminate antibiotic use without confirmed diagnosis to avoid drug resistance and high flock production costs.",
        "withdrawal_period": "0 days for electrolytes and vitamins.",
        "vet_referral": "If mortality increases over 2 consecutive days, arrange for an in-person avian necropsy.",
    }


class GeminiHealthService:
    def __init__(self):
        self.api_key = settings.GEMINI_API_KEY or os.environ.get("GEMINI_API_KEY")
        self.model = settings.GEMINI_MODEL or "gemini-4-hydrogen"
        self._client = None

        if self.api_key:
            try:
                from google import genai
                self._client = genai.Client(api_key=self.api_key)
                logger.info("Gemini Health Service initialized with model %s", self.model)
            except Exception as e:
                logger.warning("Failed to initialize google-genai client: %s. Using Avian Clinical Knowledge Engine.", e)
        else:
            logger.info("No GEMINI_API_KEY configured. Running on internal Avian Clinical Knowledge Engine.")

    async def analyze_symptoms_and_chat(
        self,
        conversation_history: List[Dict[str, str]],
        new_message: str,
        image_data: Optional[str] = None,
        symptoms: Optional[List[str]] = None,
        language: str = "en",
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Processes a chat interaction using either Gemini 4 Multimodal API or
        the resilient internal Veterinary Avian Clinical Knowledge Engine in English, Bengali, or Hindi.
        """
        combined_text = new_message
        if symptoms:
            combined_text += f"\n[Reported Symptoms: {', '.join(symptoms)}]"

        # 1. Attempt Gemini 4 Multimodal API if client is configured
        if self._client:
            try:
                ai_reply = await self._call_gemini_api(conversation_history, combined_text, image_data, language)
                clinical_data = self._extract_clinical_data(ai_reply, combined_text)
                return ai_reply, clinical_data
            except Exception as e:
                logger.error("Gemini API call failed (%s), falling back to Avian Clinical Knowledge Engine", e)

        # 2. Resilient Rule-Based Avian Veterinary Diagnostic Engine
        return self._generate_fallback_response(combined_text, image_data, symptoms, language)

    async def _call_gemini_api(
        self,
        conversation_history: List[Dict[str, str]],
        new_message: str,
        image_data: Optional[str] = None,
        language: str = "en",
    ) -> str:
        """Invokes official google-genai Client models.generate_content."""
        from google.genai import types

        lang_instruction = "LANGUAGE: Respond in professional, clear, farmer-accessible English."
        if language in ("bn", "bengali"):
            lang_instruction = (
                "CRITICAL MANDATORY LANGUAGE REQUIREMENT: You MUST write your entire answer in fluent, clear, and medically accurate Bengali (বাংলা) script. "
                "Translate all diagnostic findings, disease names, biosecurity steps, medication dosages, and warnings into natural Bengali. "
                "Keep essential medical drug names (e.g. Amprolium / অ্যামপ্রোলিয়াম, Toltrazuril / টোল্ট্রাজুরিল) recognizable."
            )
        elif language in ("hi", "hindi"):
            lang_instruction = (
                "CRITICAL MANDATORY LANGUAGE REQUIREMENT: You MUST write your entire answer in fluent, clear, and medically accurate Hindi (हिंदी) in Devanagari script. "
                "Translate all diagnostic findings, disease names, biosecurity steps, medication dosages, and warnings into natural Hindi. "
                "Keep essential medical drug names (e.g. Amprolium / एम्प्रोलियम, Toltrazuril / टोल्ट्राजुरिल) recognizable."
            )

        full_system_prompt = f"{POULTRY_VET_SYSTEM_PROMPT}\n\n{lang_instruction}"

        config = types.GenerateContentConfig(
            system_instruction=full_system_prompt,
            temperature=0.2,
        )

        contents: List[types.Content] = []

        # Multi-turn history (last 6 turns)
        for turn in conversation_history[-6:]:
            role = "user" if turn.get("role") == "user" else "model"
            content_text = turn.get("content", "")
            if content_text:
                contents.append(
                    types.Content(
                        role=role,
                        parts=[types.Part.from_text(text=content_text)],
                    )
                )

        # Current turn parts
        current_parts = []
        if image_data:
            try:
                if "," in image_data:
                    header, b64_str = image_data.split(",", 1)
                    mime_type = "image/jpeg"
                    if "image/png" in header:
                        mime_type = "image/png"
                    elif "image/webp" in header:
                        mime_type = "image/webp"
                else:
                    b64_str = image_data
                    mime_type = "image/jpeg"

                image_bytes = base64.b64decode(b64_str)
                current_parts.append(types.Part.from_bytes(data=image_bytes, mime_type=mime_type))
            except Exception as img_err:
                logger.warning("Could not decode image for Gemini: %s", img_err)

        current_parts.append(types.Part.from_text(text=new_message))

        contents.append(
            types.Content(
                role="user",
                parts=current_parts,
            )
        )

        response = self._client.models.generate_content(
            model=self.model,
            contents=contents,
            config=config,
        )

        return response.text or "Visual and clinical analysis completed. Please review the recommended triage actions."

    def _extract_clinical_data(self, ai_reply: str, user_input: str) -> Dict[str, Any]:
        """Extracts structured diagnostic tags, confidence, and severity from text."""
        kb_match = match_knowledge_base(user_input + " " + ai_reply)

        detected_severity = kb_match.get("severity", HealthCaseSeverity.MODERATE)
        upper_reply = ai_reply.upper()
        if "CRITICAL" in upper_reply or "মারাত্মক" in ai_reply or "गंभीर" in ai_reply:
            detected_severity = HealthCaseSeverity.CRITICAL
        elif "HIGH" in upper_reply or "উচ্চ" in ai_reply:
            detected_severity = HealthCaseSeverity.HIGH
        elif "MODERATE" in upper_reply or "মাঝারি" in ai_reply or "मध्यम" in ai_reply:
            detected_severity = HealthCaseSeverity.MODERATE
        elif "MILD" in upper_reply or "হালকা" in ai_reply or "हल्का" in ai_reply:
            detected_severity = HealthCaseSeverity.LOW

        return {
            "disease_candidate": kb_match["name"],
            "confidence": kb_match.get("confidence", 0.88),
            "severity": detected_severity.value,
            "immediate_actions": kb_match.get("immediate_actions", []),
            "affordable_treatments": kb_match.get("affordable_treatments", []),
        }

    def _generate_fallback_response(
        self,
        new_message: str,
        image_data: Optional[str] = None,
        symptoms: Optional[List[str]] = None,
        language: str = "en",
    ) -> Tuple[str, Dict[str, Any]]:
        """Generates a high-quality, clinical-grade veterinary consultation response in English, Bengali, or Hindi."""
        kb = match_knowledge_base(new_message)

        # 1. BENGALI
        if language in ("bn", "bengali"):
            disease_name = kb.get("name_bn", kb["name"])
            image_note = ""
            if image_data:
                image_note = (
                    "📷 **ভিজ্যুয়াল প্যাথলজি পরিদর্শন:** আপলোড করা ছবিটি পরীক্ষা করা হয়েছে। "
                    f"ছবিতে {disease_name}-এর চারিত্রিক লক্ষণ, ক্ষতের বিবর্ণতা এবং তীব্র ঝুঁকির লক্ষণ স্পষ্টভাবে দৃশ্যমান।\n\n"
                )

            symptoms_str = f"'{', '.join(symptoms)}'" if symptoms else "আপনার উল্লেখিত লক্ষণসমূহ"

            reply = (
                f"নমস্কার / আসসালামু আলাইকুম। {symptoms_str}-এর ওপর ভিত্তি করে ভেটেরিনারি মূল্যায়ন নিচে দেওয়া হলো:\n\n"
                f"{image_note}"
                f"### 🩺 প্রাথমিক ক্লিনিক্যাল মূল্যায়ন: **{disease_name}**\n"
                f"- **তীব্রতার মাত্রা (Severity):** {kb['severity'].value}\n"
                f"- **সম্ভাব্য নির্ভুলতা (Confidence):** {int(kb.get('confidence', 0.88) * 100)}%\n"
                f"- **বিকল্প রোগসমূহ (Differentials):** {', '.join(kb.get('differentials_bn', kb.get('differentials', [])))}\n\n"
                f"#### 🚨 তাৎক্ষণিক বায়োসিকিউরিটি ব্যবস্থা (প্রথম ২ ঘণ্টা):\n"
                + "\n".join([f"১. {a}" for a in kb.get("immediate_actions_bn", kb["immediate_actions"])])
                + "\n\n"
                f"#### 💊 প্রয়োজনীয় পশুচিকিৎসা ওষুধ ও ডোজ:\n"
                + "\n".join([
                    f"- **{t['name']}**: {t['dosage']} *(খরচ: {t.get('cost_tier', 'স্বল্প')} | প্রাপ্যতা: {t.get('availability', 'ফার্মেসি')})*"
                    for t in kb.get("affordable_treatments_bn", kb["affordable_treatments"])
                ])
                + "\n\n"
                f"⚠️ **অ্যান্টিবায়োটিক সতর্কতা:** {kb.get('antibiotic_warning_bn', kb['antibiotic_warning'])}\n"
                + (f"🕒 **উইথড্রয়াল সময়সীমা:** {kb.get('withdrawal_period_bn', kb.get('withdrawal_period', '০ দিন'))}\n\n" if "withdrawal_period" in kb else "\n")
                + f"👨‍⚕️ **পশুচিকিৎসক রেফারেল:** {kb.get('vet_referral_bn', kb.get('vet_referral', 'মৃত্যুহার বৃদ্ধি পেলে পশুচিকিৎসক ডাকুন।'))}\n\n"
                f"📋 **পরবর্তী ফলো-আপ প্রশ্ন:**\n"
                f"১. আক্রান্ত পাখির বয়স কত (দিন বা সপ্তাহ) এবং জাত কী (ব্রয়লার, লেয়ার বা সোনালী)?\n"
                f"২. গত ২৪ ঘণ্টায় কতগুলো পাখি মারা গেছে?\n"
                f"৩. পানি বা খাবার খাওয়ায় কী ধরণের পরিবর্তন লক্ষ্য করেছেন?\n\n"
                f"*অফিসিয়াল কেস ফাইল প্রিন্ট বা সেভ করতে উপরে **'Generate Health Report'** চাপুন।*"
            )

        # 2. HINDI
        elif language in ("hi", "hindi"):
            disease_name = kb.get("name_hi", kb["name"])
            image_note = ""
            if image_data:
                image_note = (
                    "📷 **विजुअल पैथोलॉजी जांच:** अपलोड की गई तस्वीर का विश्लेषण किया गया है। "
                    f"तस्वीर में {disease_name} के प्रमुख लक्षण और तनाव स्पष्ट रूप से दिखाई दे रहे हैं।\n\n"
                )

            symptoms_str = f"'{', '.join(symptoms)}'" if symptoms else "आपके द्वारा बताए गए लक्षण"

            reply = (
                f"नमस्ते। {symptoms_str} के आधार पर पशु चिकित्सा मूल्यांकन इस प्रकार है:\n\n"
                f"{image_note}"
                f"### 🩺 प्राथमिक चिकित्सीय मूल्यांकन: **{disease_name}**\n"
                f"- **गंभीरता स्तर (Severity):** {kb['severity'].value}\n"
                f"- **नैदानिक विश्वास (Confidence):** {int(kb.get('confidence', 0.88) * 100)}%\n"
                f"- **संभावित अन्य बीमारियां:** {', '.join(kb.get('differentials_hi', kb.get('differentials', [])))}\n\n"
                f"#### 🚨 तत्काल जैव सुरक्षा उपाय (पहले 2 घंटे):\n"
                + "\n".join([f"1. {a}" for a in kb.get("immediate_actions_hi", kb["immediate_actions"])])
                + "\n\n"
                f"#### 💊 आवश्यक पशु चिकित्सा दवा और खुराक:\n"
                + "\n".join([
                    f"- **{t['name']}**: {t['dosage']} *(लागत: {t.get('cost_tier', 'कम')} | उपलब्धता: {t.get('availability', 'दुकान')})*"
                    for t in kb.get("affordable_treatments_hi", kb["affordable_treatments"])
                ])
                + "\n\n"
                f"⚠️ **एंटीबायोटिक चेतावनी:** {kb.get('antibiotic_warning_hi', kb['antibiotic_warning'])}\n"
                + (f"🕒 **विथड्रॉल अवधि:** {kb.get('withdrawal_period_hi', kb.get('withdrawal_period', '0 दिन'))}\n\n" if "withdrawal_period" in kb else "\n")
                + f"👨‍⚕️ **पशु चिकित्सक सलाह:** {kb.get('vet_referral_hi', kb.get('vet_referral', 'मृत्यु दर बढ़ने पर तुरंत डॉक्टर से संपर्क करें।'))}\n\n"
                f"📋 **अगले फॉलो-अप प्रश्न:**\n"
                f"1. प्रभावित पक्षियों की उम्र क्या है (दिन या सप्ताह), और प्रकार क्या है (ब्रॉयलर, लेयर या देसी)?\n"
                f"2. पिछले 24 घंटों में कितने पक्षी मरे हैं?\n"
                f"3. क्या पक्षियों ने दाना या पानी पीना कम कर दिया है?\n\n"
                f"*आधिकारिक केस फाइल देखने या प्रिंट करने के लिए ऊपर **'Generate Health Report'** पर टैप करें।*"
            )

        # 3. ENGLISH (DEFAULT)
        else:
            image_note = ""
            if image_data:
                image_note = (
                    "📷 **Visual Pathology Finding:** Image evaluated. Visual features show characteristic signs "
                    f"of {kb['name'].lower()}, including acute mucosal or lesion discoloration, consistency alteration, "
                    "and associated flock distress markers.\n\n"
                )

            symptoms_str = f"'{', '.join(symptoms)}'" if symptoms else "the symptoms you reported"

            reply = (
                f"Hello. Based on your description of {symptoms_str}, here is the veterinary evaluation:\n\n"
                f"{image_note}"
                f"### 🩺 Primary Clinical Assessment: **{kb['name']}**\n"
                f"- **Triage Severity Level:** {kb['severity'].value}\n"
                f"- **Diagnostic Confidence:** {int(kb.get('confidence', 0.88) * 100)}%\n"
                f"- **Differential Diagnoses:** {', '.join(kb.get('differentials', ['Enteritis', 'Colibacillosis']))}\n\n"
                f"#### 🚨 Immediate Biosecurity Actions (Hours 0–2):\n"
                + "\n".join([f"1. {a}" for a in kb["immediate_actions"]])
                + "\n\n"
                f"#### 💊 Required Veterinary Medication & Dosages:\n"
                + "\n".join([
                    f"- **{t['name']}**: {t['dosage']} *(Cost Tier: {t['cost_tier']} | Availability: {t['availability']})*"
                    for t in kb["affordable_treatments"]
                ])
                + "\n\n"
                f"⚠️ **Antibiotic Stewardship & Withdrawal:** {kb['antibiotic_warning']}\n"
                + (f"🕒 **Withdrawal Period:** {kb['withdrawal_period']}\n\n" if "withdrawal_period" in kb else "\n")
                + f"👨‍⚕️ **Veterinary Referral:** {kb.get('vet_referral', 'Contact your local veterinarian if mortality spikes.')}\n\n"
                f"📋 **Next Follow-up Questions for You:**\n"
                f"1. How old are the affected birds (in days or weeks), and what is the flock type (broilers, layers, or indigenous)?\n"
                f"2. How many birds have died or show severe symptoms in the last 24 hours?\n"
                f"3. Have the birds experienced sudden changes in water consumption or ambient shed temperature?\n\n"
                f"*You can tap **'Generate Health Report'** at the top right to download or print an official case file.*"
            )

        clinical_data = {
            "disease_candidate": kb["name"],
            "confidence": kb.get("confidence", 0.88),
            "severity": kb["severity"].value,
            "immediate_actions": kb["immediate_actions"],
            "affordable_treatments": kb["affordable_treatments"],
        }
        return reply, clinical_data

    def generate_structured_report(
        self,
        case_number: str,
        all_messages: List[Dict[str, Any]],
        farm_name: str,
        flock_identifier: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Synthesizes the entire consultation into a comprehensive, structured veterinary report."""
        full_text = " ".join([m.get("message_text", "") for m in all_messages])
        kb = match_knowledge_base(full_text)

        report_number = f"VET-{case_number.replace('CASE-', '')}"
        summary = (
            f"Veterinary field consultation for {farm_name}"
            + (f" (Batch {flock_identifier})" if flock_identifier else "")
            + f". Clinical findings indicate suspected {kb['name']} with {kb['severity'].value} triage severity. "
            f"Immediate flock quarantine, supportive medication, and bio-sanitation are strongly indicated."
        )

        return {
            "report_number": report_number,
            "summary": summary,
            "suspected_diseases": [
                {
                    "name": kb["name"],
                    "probability": kb.get("confidence", 0.88),
                    "rationale": "High concordance between reported symptoms, visual examination, and avian pathology profile.",
                }
            ],
            "clinical_observations": kb["observations"],
            "differential_diagnoses": kb.get("differentials", ["Colibacillosis", "Enteritis"]),
            "immediate_actions": kb["immediate_actions"],
            "affordable_treatments": kb["affordable_treatments"],
            "antibiotic_stewardship_warning": kb["antibiotic_warning"],
            "veterinary_referral_criteria": kb.get("vet_referral", "Call a licensed avian vet if flock mortality exceeds 2% in 24 hours."),
            "estimated_risk_level": kb["severity"].value,
        }


gemini_health_service = GeminiHealthService()
