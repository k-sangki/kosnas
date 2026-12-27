import { readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * 국내 종목 로고(public/logos/kr/{코드}.webp). 회사 공식 로고를 그대로 쓰며 collector/kr_logos.py가 매일 새 종목만 채운다.
 * 파일 목록은 빌드 때만 읽는다. 정적 페이지에서만 쓸 것(Worker에는 이 폴더가 없다).
 */
let have: Set<string> | undefined;

export function krLogo(code: string): string | null {
  have ??= new Set(readdirSync(join(process.cwd(), "public/logos/kr")));
  return have.has(`${code}.webp`) ? `/logos/kr/${code}.webp` : null;
}
