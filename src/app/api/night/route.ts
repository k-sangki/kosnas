// 배포에서는 Workers 진입점이 Next.js보다 먼저 받는다(CPU 절약). 이 라우트는 next dev용
import { nightGET } from "@/lib/night-api";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => nightGET(req);
