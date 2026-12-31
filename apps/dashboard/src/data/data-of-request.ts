import { cookies } from "next/headers";

import type { Data } from "@frame/data/data.ts";
import {
  NO_DATA,
  SAMPLE_COOKIE,
  sampleData,
  sampleStateOf,
  type SampleState,
} from "@frame/data/sample-data.ts";

/** The state of the sample data that this request asks for; null where the server was not started for it. */
export async function sampleOfRequest(): Promise<SampleState | null> {
  // Whoever asks for the cookie is drawn for each request. Asked after the word, a page would be drawn once for everybody, when the app is built.
  const cookie = (await cookies()).get(SAMPLE_COOKIE)?.value;
  return sampleStateOf(process.env.FRAME_SAMPLE_DATA, cookie);
}

/** The data for one request. It is made anew for each: one server answers many people, and none may see another's. */
export async function dataOfRequest(): Promise<Data> {
  const sample = await sampleOfRequest();
  if (sample === null) throw new Error(NO_DATA);
  return sampleData(sample);
}
