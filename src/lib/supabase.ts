import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ajnagoszuinxpeqwytqm.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_qvT77p1kHEQLpYSGgEAPmg_laWh3NTr';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);
