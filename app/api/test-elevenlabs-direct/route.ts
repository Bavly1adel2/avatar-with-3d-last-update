import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const apiKey = process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY;
  
  if (!apiKey) {
    return NextResponse.json({
      success: false,
      error: 'API key not found'
    }, { status: 400 });
  }

  try {
    // Test the API key by making a simple request to get user info
    const response = await fetch('https://api.elevenlabs.io/v1/user', {
      headers: {
        'xi-api-key': apiKey,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json({
        success: false,
        error: `API key test failed: ${response.status} ${response.statusText}`,
        details: errorText,
        apiKeyLength: apiKey.length,
        apiKeyStart: apiKey.substring(0, 10) + '...'
      }, { status: response.status });
    }

    const userData = await response.json();
    
    return NextResponse.json({
      success: true,
      message: 'API key is valid!',
      user: {
        subscription: userData.subscription,
        characterCount: userData.subscription?.character_count || 0,
        characterLimit: userData.subscription?.character_limit || 0
      }
    });

  } catch (error) {
    return NextResponse.json({
      success: false,
      error: 'Failed to test API key',
      details: error instanceof Error ? error.message : 'Unknown error',
      apiKeyLength: apiKey.length,
      apiKeyStart: apiKey.substring(0, 10) + '...'
    }, { status: 500 });
  }
}
