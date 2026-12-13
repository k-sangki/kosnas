import archiveJson from "@/data/brief-archive.json";
import { byDay, type Brief } from "./brief";

/** 지난 요약 모음(서버 페이지 전용 — 첫 화면 번들에 넣지 않는다) */
export const archive = (archiveJson as { items: Brief[] }).items;
export const briefDays = byDay(archive);
