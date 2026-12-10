import "server-only";

import { cookies } from "next/headers";

import {
  AREA_FILTER_COOKIE,
  type AreaFilter,
  parseAreaFilter,
} from "./area-filter";

/** This device's Projects area filter, read on the server. */
export async function readAreaFilter(): Promise<AreaFilter> {
  return parseAreaFilter((await cookies()).get(AREA_FILTER_COOKIE)?.value);
}
