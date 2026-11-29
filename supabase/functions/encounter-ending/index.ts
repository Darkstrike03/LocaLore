import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response("Missing authorization header", { status: 401, headers: corsHeaders });
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (userError || !user) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders });
    }

    const { cardId, result, story, creatureName, lastFewMessages } = await req.json();
    if (!cardId || !['win', 'loss'].includes(result) || !story || !creatureName || typeof creatureName !== 'string' || !Array.isArray(lastFewMessages)) {
      return new Response("Invalid request body", { status: 400, headers: corsHeaders });
    }

    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: userCard, error: cardError } = await adminSupabase
      .from('user_cards')
      .select('id,user_id')
      .eq('id', cardId)
      .single();

    if (cardError || !userCard || userCard.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Card not found or unauthorized: " + (cardError?.message || "") }), { status: 404, headers: corsHeaders });
    }

    const NVIDIA_API_KEY = Deno.env.get("NVIDIA_API_KEY");
    const API_KEY = NVIDIA_API_KEY || Deno.env.get("GROQ_API_KEY");
    if (!API_KEY) {
      return new Response(JSON.stringify({ error: "API key not configured" }), { status: 500, headers: corsHeaders });
    }

    const API_URL = NVIDIA_API_KEY 
      ? "https://integrate.api.nvidia.com/v1/chat/completions"
      : "https://api.groq.com/openai/v1/chat/completions";

    const MODEL = NVIDIA_API_KEY 
      ? "meta/llama-3.3-70b-instruct" 
      : "meta/llama-3.1-70b-instruct";

    const conversationSummary = lastFewMessages.map((m: any) => `${m.role === 'user' ? 'YOU' : story.name}: ${m.content}`).join('\n');
    const playerWon = result === 'win' ? 'yes' : 'no';

    const endingPrompt = `
Generate a short ending for this horror story.

VICTIM: ${story.name}, ${story.age}, ${story.occupation}
CREATURE: ${creatureName}
PLAYER WON: ${playerWon}
CONVERSATION SUMMARY: ${conversationSummary}

If player won:
- 2–3 sentences. ${story.name} is free. Reference ${story.bondDetail} one last time — as relief, not horror.
- Make it feel earned. They saved a real person.

If player lost:
- 2–3 sentences written as a recovered message found later.
- Reference ${story.lastNormalMoment} — the contrast is the horror.
- End mid-sentence.

Output raw text only. No labels.
`;

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: endingPrompt }
        ],
        temperature: 0.75,
        max_tokens: 180,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("Ending API Error:", err);
      return new Response(JSON.stringify({ error: `Ending API Error (${response.status}): ${err}` }), { status: 500, headers: corsHeaders });
    }

    const data = await response.json();
    const ending = data.choices?.[0]?.message?.content || data.choices?.[0]?.text;
    if (!ending) {
      return new Response(JSON.stringify({ error: "Empty ending response from LLM" }), { status: 500, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ ending: ending.trim() }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err: any) {
    console.error("Encounter ending error:", err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
