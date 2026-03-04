exports.handler = async (event) => {
  // Accepte uniquement les requêtes POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Allow': 'POST' },
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  // Vérification de la clé API au démarrage
  if (!process.env.BREVO_API_KEY) {
    console.error('BREVO_API_KEY manquante');
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Configuration serveur manquante' })
    };
  }

  let email, listId;

  // Parse sécurisé du body
  try {
    ({ email, listId } = JSON.parse(event.body));
  } catch {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Body JSON invalide' })
    };
  }

  // Validation email plus robuste
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Email invalide' })
    };
  }

  // Validation listId
  const resolvedListId = parseInt(listId) || 2;
  if (isNaN(resolvedListId) || resolvedListId <= 0) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'listId invalide' })
    };
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'content-type': 'application/json',
        'api-key': process.env.BREVO_API_KEY
      },
      body: JSON.stringify({
        email: email.toLowerCase().trim(), // normalisation
        listIds: [resolvedListId],
        updateEnabled: true
      })
    });

    // Contact déjà inscrit (204) → succès
    if (res.ok || res.status === 204) {
      return {
        statusCode: 200,
        body: JSON.stringify({ success: true })
      };
    }

    // Lire l'erreur Brevo pour mieux la relayer
    const errorBody = await res.json().catch(() => ({}));
    const alreadyExists = errorBody?.code === 'duplicate_parameter';

    if (alreadyExists) {
      return {
        statusCode: 200,
        body: JSON.stringify({ success: true, alreadySubscribed: true })
      };
    }

    console.error('Erreur Brevo:', res.status, errorBody);
    return {
      statusCode: res.status,
      body: JSON.stringify({ error: errorBody?.message || 'Erreur Brevo' })
    };

  } catch (err) {
    console.error('Erreur serveur:', err.message);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Erreur serveur interne' })
    };
  }
};
