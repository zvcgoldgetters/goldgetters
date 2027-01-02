/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
/* DO NOT MODIFY IT BECAUSE IT COULD BE REWRITTEN AT ANY TIME. */
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';
import '@payloadcms/next/css';
import type { Metadata } from 'next';
import type { ServerFunctionClient } from 'payload';
import { handleServerFunctions, RootLayout } from '@payloadcms/next/layouts';
import React from 'react';

import { importMap } from './admin/importMap.js';
import './custom.scss';

type Args = {
  children: React.ReactNode;
};

export const metadata: Metadata = {
  title: 'Goldgetters Admin',
  description: 'Content management system',
};

const serverFunction: ServerFunctionClient = async function (args) {
  'use server';
  return handleServerFunctions({
    ...args,
    config: getRequestPayloadConfig(),
    importMap,
  });
};

const Layout = ({ children }: Args) => (
  <RootLayout
    config={getRequestPayloadConfig()}
    importMap={importMap}
    serverFunction={serverFunction}
  >
    {children}
  </RootLayout>
);

export default Layout;
