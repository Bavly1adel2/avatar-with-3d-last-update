import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const apiKey = process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY;
  const voiceId = process.env.NEXT_PUBLIC_ELEVENLABS_VOICE_ID;
  
  return NextResponse.json({
    success: true,
    apiKeyExists: !!apiKey,
    apiKeyLength: apiKey ? apiKey.length : 0,
    apiKeyStart: apiKey ? apiKey.substring(0, 10) + '...' : 'none',
    voiceId: voiceId || 'default',
    allEnvVars: {
      NEXT_PUBLIC_ELEVENLABS_API_KEY: apiKey ? '***' + apiKey.slice(-4) : 'missing',
      NEXT_PUBLIC_ELEVENLABS_VOICE_ID: voiceId || 'missing'
    }
  });
}
