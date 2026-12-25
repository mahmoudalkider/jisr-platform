import type { Opportunity } from "../types";

export const demoOpportunities: Opportunity[] = [
  {
    id: "demo-1", title: "متدرب تطوير واجهات ويب", organization: "مثال تجريبي - شركة تقنية",
    description: "فرصة تدريبية تعليمية لاكتساب خبرة في HTML وCSS وJavaScript والعمل ضمن فريق تطوير.",
    opportunity_type: "internship", work_mode: "remote", country: "دولي", city: null,
    source_name: "بيانات تجريبية", source_url: "https://example.com", apply_url: "https://example.com",
    published_at: new Date().toISOString(), deadline: null, employment_type: "تدريب",
    experience_level: "مبتدئ", eligibility: "تحقق من شروط الجهة المعلنة", status: "published", verified_at: null
  },
  {
    id: "demo-2", title: "مساعد دعم تقني", organization: "مثال تجريبي - مؤسسة محلية",
    description: "وظيفة تجريبية لعرض طريقة ظهور الإعلانات. ليست فرصة حقيقية ولا يجوز التقديم عليها.",
    opportunity_type: "job", work_mode: "onsite", country: "السودان", city: "الخرطوم",
    source_name: "بيانات تجريبية", source_url: "https://example.com", apply_url: "https://example.com",
    published_at: new Date().toISOString(), deadline: null, employment_type: "دوام كامل",
    experience_level: "مبتدئ", eligibility: "مثال فقط", status: "published", verified_at: null
  }
];
