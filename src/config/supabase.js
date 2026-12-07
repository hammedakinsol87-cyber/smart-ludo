import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://sxccmzpcuixklwwzblju.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_gORihw1DBoV6ISzer7vkjQ_ez4W6ecW';

// Change this code before deploying to production
export const MODERATOR_ACCESS_CODE = 'SMART2026';

export const PALMPAY_ACCOUNT = {
  bank: 'PalmPay',
  number: '8117344443',
  name: 'HAMMED AKINSOLA'
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
