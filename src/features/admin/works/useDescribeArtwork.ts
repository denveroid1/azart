// State of the "generate title and description" button: spinner and message.
// The request itself is requestDescription (describeArtwork.ts); here the browser pieces are
// plugged in: the Supabase client, fetch for stored photos, and canvas scaling.
// Extracted from WorkFormModal (12.11.3).
import { useState } from 'react';
import type { Texts } from '@/shared/i18n/i18n.ts';
import { supabase } from '@/data/supabase/supabaseClient.ts';
import { blobToBase64Scaled } from '@/shared/lib/image.ts';
import {
  requestDescription,
  type DescribeFields,
  type DescribeInput,
  type DescribeInvoke,
} from '@/features/admin/works/describeArtwork.ts';

export function useDescribeArtwork(t: Texts) {
  const [describing, setDescribing] = useState(false);
  const [message, setMessage] = useState('');

  // onFields receives the generated text on success; the caller decides how to put it in the form.
  async function describe(input: DescribeInput, onFields: (f: DescribeFields) => void) {
    setMessage('');
    setDescribing(true);
    try {
      const sb = supabase;
      const invoke: DescribeInvoke | null = sb
        ? (name, opts) => sb.functions.invoke(name, opts)
        : null;
      const res = await requestDescription(
        input,
        { invoke, fetchBlob: async (url) => (await fetch(url)).blob(), scale: blobToBase64Scaled },
        t,
      );
      if (res.kind === 'ok') onFields(res.fields);
      else setMessage(res.message);
    } finally {
      setDescribing(false);
    }
  }

  return { describing, message, describe };
}
