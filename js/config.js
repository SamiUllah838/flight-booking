// Paste your own values from Supabase -> Project Settings -> API
const SUPABASE_URL = "https://yrampowkpxkkugkjhisd.supabase.co";
const SUPABASE_KEY = "sb_publishable_GMdt0Gm3s56_I0ySNOYRew_xt3ZKyUR";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Same constants as Test.h
const PLANE_ROWS = 10;
const PLANE_COLS = 6;
const FIRST_CLASS_ROWS = 2;
const FIRST_CLASS_FARE = 15000;
const ECONOMY_FARE = 8000;
const CANCELLATION_FEE_RATE = 0.20;