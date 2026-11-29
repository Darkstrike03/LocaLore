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

    const { cardId } = await req.json();
    if (!cardId) {
      return new Response("Invalid request body", { status: 400, headers: corsHeaders });
    }

    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: userCard, error: cardError } = await adminSupabase
      .from('user_cards')
      .select('id,user_id,card_def_id')
      .eq('id', cardId)
      .single();

    if (cardError || !userCard) {
      return new Response(JSON.stringify({ error: "Card not found: " + (cardError?.message || "") }), { status: 404, headers: corsHeaders });
    }

    if (userCard.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "You don't own this card" }), { status: 403, headers: corsHeaders });
    }

    const { data: cardDefinition, error: defError } = await adminSupabase
      .from('card_definitions')
      .select('id,creature_id')
      .eq('id', userCard.card_def_id)
      .single();

    if (defError || !cardDefinition) {
      return new Response(JSON.stringify({ error: "Card definition not found" }), { status: 500, headers: corsHeaders });
    }

    const { data: creature, error: creatureError } = await adminSupabase
      .from('creatures')
      .select('name,creature_type,description,origin_story,abilities,survival_tips')
      .eq('id', cardDefinition.creature_id)
      .single();

    if (creatureError || !creature) {
      return new Response(JSON.stringify({ error: "Creature data missing for this card" }), { status: 500, headers: corsHeaders });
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

    const storyPrompt = `
You are generating a victim profile for a horror survival game.
The player will be trying to save this person from a folklore creature.

CREATURE: "${creature.name}" — ${creature.creature_type}
CREATURE BEHAVIOR: "${creature.description}"
CREATURE WEAKNESS: "${creature.survival_tips}"

Generate a short victim profile with these fields, output as JSON only:

{
  "name": "A common local first name matching the creature's region of origin",
  "age": "Between 17 and 35",
  "occupation": "Something ordinary — student, shopkeeper, nurse, night guard, etc.",
  "location": "A specific mundane location that fits the creature's habitat — not a haunted house, somewhere normal that became wrong",
  "personalFear": "One specific personal fear or trauma that this creature can weaponize. Must be emotionally grounded — fear of abandonment, guilt over a past event, grief, etc.",
  "lastNormalMoment": "One sentence. What were they doing 10 minutes before this started? Make it painfully ordinary.",
  "bondDetail": "One small specific detail that makes them feel real — a habit, something they were worried about today, someone they were thinking about",
  "creatureAngle": "How does this specific creature exploit this person's specific fear? Be precise. This is how the AI will psychologically torment the player.",
  "openingMessage": "The first message the victim sends. Lowercase, panicked, specific to their location and situation. Max 2 sentences. Must feel like a real person who just grabbed their phone."
}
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
          { role: "system", content: storyPrompt }
        ],
        temperature: 0.7,
        max_tokens: 250,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("Story API Error:", err);
      return new Response(JSON.stringify({ error: `Story API Error (${response.status}): ${err}` }), { status: 500, headers: corsHeaders });
    }

    const data = await response.json();
    const textResponse = data.choices?.[0]?.message?.content || data.choices?.[0]?.text;
    if (!textResponse) {
      return new Response(JSON.stringify({ error: "Empty story response from LLM" }), { status: 500, headers: corsHeaders });
    }

    let story;
    try {
      story = JSON.parse(textResponse.trim());
    } catch {
      const jsonMatch = textResponse.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        console.error("Story parse error: no JSON found", textResponse);
        return new Response(JSON.stringify({ error: "Unable to parse story JSON from LLM response" }), { status: 500, headers: corsHeaders });
      }
      try {
        story = JSON.parse(jsonMatch[0])
      } catch (e) {
        console.error("Story parse error:", e, textResponse);
        return new Response(JSON.stringify({ error: "Unable to parse story JSON from LLM response" }), { status: 500, headers: corsHeaders });
      }
    }

    return new Response(JSON.stringify({ story }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err: any) {
    console.error("Encounter story error:", err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
