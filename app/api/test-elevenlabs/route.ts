import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const apiKey = process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY;
  const voiceId = process.env.NEXT_PUBLIC_ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';

  if (!apiKey) {
    return NextResponse.json({
      success: false,
      error: 'API key not found. Please add NEXT_PUBLIC_ELEVENLABS_API_KEY to your .env.local file'
    }, { status: 400 });
  }

  try {
    // Test the API key by making a simple request
    const response = await fetch(`https://api.elevenlabs.io/v1/voices/${voiceId}`, {
      headers: {
        'xi-api-key': apiKey,
      },
    });

    if (!response.ok) {
      return NextResponse.json({
        success: false,
        error: `API key test failed: ${response.status} ${response.statusText}`,
        details: await response.text()
      }, { status: response.status });
    }

    const voiceData = await response.json();
    
    return NextResponse.json({
      success: true,
      message: 'API key is valid!',
      voice: {
        id: voiceData.voice_id,
        name: voiceData.name,
        category: voiceData.category
      }
    });

  } catch (error) {
    return NextResponse.json({
      success: false,
      error: 'Failed to test API key',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
