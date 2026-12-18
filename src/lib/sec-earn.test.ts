import { describe, expect, it } from "vitest";
import { guidance, netIncome, nonGaapEps, plainText, readRelease, revenue } from "./sec-earn";

// 엔비디아 보도자료 모양(2026-11-17 3분기 FY27: 매출 $115.8B, GAAP $2.70 · Non-GAAP $2.68)
const NVDA = `<p>NVIDIA Announces Financial Results for Third Quarter Fiscal 2027</p>
<ul><li>Record revenue of $115.8 billion, up 103% from a year ago</li></ul>
<p>NVIDIA reported revenue for the third quarter ended October 25, 2026, of $115.8 billion. GAAP and non-GAAP gross margins were 74.8% and 74.9%, respectively. For the quarter, GAAP and non-GAAP earnings per diluted share were $2.70 and $2.68, respectively.</p>
<p>Outlook</p><p>NVIDIA's outlook for the fourth quarter of fiscal 2027 is as follows: Revenue is expected to be $130.0 billion, plus or minus 3%.</p>
<table><tr><td>GAAP</td></tr><tr><td>($ in millions, except earnings per share)</td><td>Q3 FY27</td></tr>
<tr><td>Revenue</td><td>$</td><td>115,800</td></tr><tr><td>Net income</td><td>$</td><td>65,287</td></tr><tr><td>Diluted earnings per share</td><td>$</td><td>2.70</td></tr></table>
<table><tr><td>Non-GAAP</td></tr><tr><td>Net income</td><td>$</td><td>64,900</td></tr><tr><td>Diluted earnings per share</td><td>$</td><td>2.68</td></tr></table>`;

describe("SEC 실적 보도자료", () => {
  it("엔비디아: 문장의 Non-GAAP EPS·매출", () => {
    const t = plainText(NVDA);
    expect(nonGaapEps(t)).toBe(2.68);
    expect(revenue(t)).toBe(115.8e9);
    expect(readRelease(NVDA, 2.49, 108.7e9)).toMatchObject({ a: 2.68, ra: 115.8e9, na: 65_287e6, ga: 130e9 });
  });
  it("문장이 없으면 표의 Non-GAAP 줄(GAAP 줄은 건너뜀)", () => {
    const t = plainText(NVDA.replace(/For the quarter, GAAP and non-GAAP[^<]*/, ""));
    expect(nonGaapEps(t)).toBe(2.68);
  });
  it("Adjusted 문장·괄호 음수", () => {
    expect(nonGaapEps("Adjusted diluted EPS was $(0.12) compared with")).toBe(-0.12);
    expect(nonGaapEps("Adjusted EPS of $1.95 versus")).toBe(1.95);
  });
  it("GAAP만 있으면 쓰지 않는다 · 예상에서 너무 먼 값도", () => {
    expect(nonGaapEps("Diluted earnings per share $ 2.70")).toBeNull();
    expect(readRelease(NVDA, 1.2, 108.7e9).a).toBeNull();
    expect(readRelease(NVDA, 2.49, 50e9).ra).toBeNull();
  });
  it("순이익: 문장 또는 GAAP 표(Non-GAAP 줄은 건너뜀)", () => {
    expect(netIncome("GAAP net income was $65.3 billion, up 9%")).toBe(65.3e9);
    expect(netIncome("GAAP net loss of $120 million")).toBe(-120e6);
    expect(netIncome("(in millions) Non-GAAP Net income $ 64,900 GAAP Net income $ 65,287")).toBe(65_287e6);
  });
  it("사업부 매출 문장보다 전체 매출", () => {
    expect(revenue("Data Center revenue was a record $107.6 billion. ($ in millions) Revenue $ 115,800")).toBe(115_800e6);
    expect(revenue("NVIDIA reported revenue for the third quarter ended October 25, 2026, of $115.8 billion")).toBe(115.8e9);
  });
  it("다음 분기 매출 가이던스", () => {
    expect(guidance("Outlook Revenue is expected to be $130.0 billion, plus or minus 3%.")).toEqual({ ga: 130e9, gl: 126.1e9, gh: 133.9e9 });
    expect(guidance("Outlook For the fourth quarter, AMD expects revenue to be approximately $9.6 billion, plus or minus $300 million")).toEqual({ ga: 9.6e9, gl: 9.3e9, gh: 9.9e9 });
    expect(guidance("Guidance: revenue in the range of $4.10 billion to $4.30 billion")?.ga).toBeCloseTo(4.2e9);
    expect(guidance("Revenue was $5.0 billion, up 10%")).toBeNull();
  });
  it("표 단위로 매출", () => {
    expect(revenue("(in millions) Total revenues $ 12,345 $ 11,000")).toBe(12_345e6);
  });
  it("마이크론: 순이익 금액 뒤의 'or $X per diluted share' · ± 가이던스(&#177;)", () => {
    const MU = `<p>GAAP net income of $47.21 billion, or $41.19 per diluted share</p><p>Non-GAAP net income of $45.90 billion, or $39.93 per diluted share</p>
<p>Revenue of $63.61 billion versus $54.23 billion</p><p>Outlook</p><table><tr><td>Revenue</td><td>$68.0 billion &#177; $1.5 billion</td></tr></table>`;
    expect(nonGaapEps(plainText(MU))).toBe(39.93);
    expect(readRelease(MU, 38.22, 62.16e9)).toMatchObject({ a: 39.93, ra: 63.61e9, na: 47.21e9, ga: 68e9, gl: 66.5e9, gh: 69.5e9 });
  });
});
