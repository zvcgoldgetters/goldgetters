/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
/* DO NOT MODIFY IT BECAUSE IT COULD BE REWRITTEN AT ANY TIME. */
import type { Metadata } from 'next';

import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';
import { generatePageMetadata, RootPage } from '@payloadcms/next/views';
import { importMap } from '../importMap';

type Args = {
  params: Promise<{
    segments: string[];
  }>;
  searchParams: Promise<{
    [key: string]: string | string[];
  }>;
};

export const generateMetadata = async ({
  params,
  searchParams,
}: Args): Promise<Metadata> =>
  generatePageMetadata({
    config: getRequestPayloadConfig(),
    params,
    searchParams,
  });

const Page = async ({ params, searchParams }: Args) =>
  RootPage({
    config: getRequestPayloadConfig(),
    params,
    searchParams,
    importMap,
  });

export default Page;
