exports.handler = async (event) => {
  const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

  const corsHeaders = {
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  // Handle preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders, body: 'Method Not Allowed' };
  }

  let email, listId;

  try {
    ({ email, listId } = JSON.parse(event.body));
  } catch {
    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Corps de requête invalide' }),
    };
  }

  // Stronger email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Email invalide' }),
    };
  }

  // Validate listId
  const resolvedListId = Number.isInteger(listId) && listId > 0 ? listId : 2;

  try {
    const res = await fetch('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': process.env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        email,
        listIds: [resolvedListId],
        updateEnabled: true,
      }),
    });

    // 201 = created, 204 = updated (updateEnabled:true)
    if (res.status === 201 || res.status === 204) {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true }),
      };
    }

    const brevoError = await res.json().catch(() => ({}));

    // Brevo code 'duplicate_parameter' = contact already in list (not an error for us)
    if (res.status === 400 && brevoError.code === 'duplicate_parameter') {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, alreadySubscribed: true }),
      };
    }

    console.error('Brevo error:', brevoError);
    return {
      statusCode: 502,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Erreur Brevo', detail: brevoError.message }),
    };
  } catch (err) {
    console.error('Server error:', err);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Erreur serveur' }),
    };
  }
};
