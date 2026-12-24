import { useEffect, useRef, useState, type CSSProperties } from "react";
import { casesApi, type CaseListItem, type CaseRewardPreview } from "@/lib/casesApi";
import { haptic, hapticNotify } from "@/lib/telegram";
import { getCasesCache, setCasesCache, refreshCasesInBackground } from "@/lib/dataCache";
import { CASES_CSS } from "./casesGameCss";

type Lang = "ru" | "en";

// TEMP_MARKER_WILL_REPLACE_FULL
export default function CasesGame() { return null; }
