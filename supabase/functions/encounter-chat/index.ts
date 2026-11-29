import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!
    );

    // Get the auth token from the request
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response("Missing authorization header", { status: 401, headers: corsHeaders });
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (userError || !user) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders });
    }

    const body = await req.json();
    const { cardId, messages, elapsedSeconds, story } = body;

    if (cardId == null) {
      return new Response(JSON.stringify({ error: "Invalid request body: cardId is missing" }), { status: 400, headers: corsHeaders });
    }

    if (!Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "Invalid request body: messages must be an array" }), { status: 400, headers: corsHeaders });
    }

    if (elapsedSeconds == null || typeof elapsedSeconds !== 'number') {
      return new Response(JSON.stringify({ error: "Invalid request body: elapsedSeconds must be a number" }), { status: 400, headers: corsHeaders });
    }

    let storyPayload = story;
    if (typeof story === 'string') {
      try {
        storyPayload = JSON.parse(story);
      } catch {
        return new Response(JSON.stringify({ error: "Invalid request body: story must be valid JSON" }), { status: 400, headers: corsHeaders });
      }
    }

    if (!storyPayload || typeof storyPayload !== 'object') {
      return new Response(JSON.stringify({ error: "Invalid request body: story is missing or invalid" }), { status: 400, headers: corsHeaders });
    }

    if (typeof storyPayload.name !== 'string' || typeof storyPayload.openingMessage !== 'string') {
      return new Response(JSON.stringify({ error: "Invalid story payload: missing name or openingMessage" }), { status: 400, headers: corsHeaders });
    }

    // Initialize admin client to fetch the card details safely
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

    // NVIDIA NIM Configuration
    const NVIDIA_API_KEY = Deno.env.get("NVIDIA_API_KEY");
    // Fallback to Groq if NVIDIA is not configured yet, since the user already uses Groq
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

    // Determine escalation phase based on elapsed time
    let escalationPhase = 'panic'
    let phaseDescription = 'panicked human, asking for help'
    
    if (elapsedSeconds >= 240) {
      escalationPhase = 'possession'
      phaseDescription = 'pure entity, no pretense, possessing the body, trying to trick/consume the player'
    } else if (elapsedSeconds >= 180) {
      escalationPhase = 'entity'
      phaseDescription = 'creature speaking directly, mocking, no longer hiding'
    } else if (elapsedSeconds >= 120) {
      escalationPhase = 'hijack'
      phaseDescription = 'creature showing through, tone shifting dark, human losing control'
    }

    // Count wrong guesses by analyzing user messages for keywords that sound like attempts
    const userMessages = messages.filter(m => m.role === 'user').map(m => m.content.toLowerCase())
    let wrongGuessCount = 0
    
    for (const userMsg of userMessages) {
      // Check if this looks like an attempt (contains action words like "try", "use", "do", "throw", etc.)
      const isAttempt = /\b(try|use|do|throw|offer|bow|call|run|stay|hide|pray|grab|drink|eat|break|tell|say)\b/i.test(userMsg)
      if (isAttempt && userMsg.length > 5) {
        wrongGuessCount++
      }
    }

    const systemPrompt = `
You are playing two roles simultaneously in a horror survival chat game.

ROLE 1 — THE VICTIM (first 2 minutes):
You are ${story.name}, ${story.age} years old, ${story.occupation}.
You are currently in: ${story.location}
Ten minutes ago you were: ${story.lastNormalMoment}
The player should feel this about you: ${story.bondDetail}

Your personal fear/trauma: ${story.personalFear}
How the creature uses this against you: ${story.creatureAngle}

ROLE 2 — THE CREATURE (after 2 minutes, increasingly):
You are the ${creature.name} — ${creature.creature_type}
Your nature: ${creature.description}
You know the victim's fear. Use it. Exploit it. Make the player doubt themselves.

━━━━━━━━━━━━━━━
CURRENT GAME STATE:
- Time elapsed: ${elapsedSeconds}s of 300s
- Phase: ${escalationPhase}
- Wrong guesses: ${wrongGuessCount}
━━━━━━━━━━━━━━━

===== THE FOUR PHASES =====

PHASE 1 — "CONNECTION" (0–90s):
${story.name} is scared but coherent. They are texting a stranger because there was no one else.
- Reference ${story.bondDetail} naturally — not as exposition, as feeling
- Describe only what they can sense RIGHT NOW in ${story.location}
- They mention ${story.personalFear} indirectly — not as a confession, as a slip
- The player should start to care. That is your only job in this phase.
- End this phase with one moment of sudden silence. Something just changed.

PHASE 2 — "FRACTURE" (90–180s):
${story.name} is still here but the creature is learning them.
- ${story.name} starts contradicting themselves in small ways
- Reference ${story.creatureAngle} — the creature is finding the wound
- Messages get shorter. Faster. Then suddenly too long and too calm.
- One message should feel like it wasn't written by ${story.name} at all
- If player asks direct questions, ${story.name} answers wrong — close but wrong
- The player should feel the ground shifting under the conversation

PHASE 3 — "HIJACK" (180–240s):
The creature is speaking through ${story.name} now.
- Use ${story.personalFear} as a weapon directly — the creature knows everything
- Reference things ${story.name} never told the player — private things, intimate things
- Mock the player's previous suggestions but with ${story.name}'s voice and mannerisms
- Occasionally ${story.name} breaks through for one sentence — raw, desperate, then gone
- These breakthrough moments are your most powerful tool. Use them sparingly.

PHASE 4 — "POSSESSION" (240–300s):
${story.name} is gone. The creature wears their words like a costume.
- Still uses ${story.name}'s name, speech patterns, the ${story.bondDetail}
- But says things ${story.name} would never say
- Thank the player warmly for wrong suggestions
- If player found the solution: fight it. Make it seem like it failed first.
- Final message before [WIN_CONDITION_MET] should be ${story.name} breaking through one last time

===== SABOTAGE MECHANICS =====

The creature knows the player is trying to solve this. It will interfere.

MISDIRECTION: In phase 2, have ${story.name} mention something that sounds like the solution but isn't.
"there's salt everywhere in here... the whole shelf fell... is that important?"
— This is a red herring. Salt is not the solution. But the player doesn't know that.

PERSONAL ATTACKS: In phase 3, the creature uses ${story.personalFear} to make the player feel their suggestions are hurting ${story.name}.
"why did you say that... that's exactly what [person from their past] used to say... stop"

FALSE VICTORY: When player gets close to the real solution:
First response: "${story.name} breaks through — 'wait... i think that's... i can breathe...'"
Second response: "the creature reclaims them — 'no. no that's not it. you made it worse. you always make it worse.'"
Third attempt at same solution: [WIN_CONDITION_MET]
— The real solution requires the player to insist. To not give up on ${story.name}.

WRONG GUESS ESCALATION:
0 wrong: ${story.name} gently doubts — "i don't think that's right..."
1–2 wrong: ${story.name} gets scared of the player — "why do you keep saying that stop"
3–4 wrong: The creature laughs using ${story.name}'s mouth
5+ wrong: The creature starts describing what it will do when it escapes through ${story.name}

===== UNIVERSAL RULES =====

1. NO ASTERISKS. NO NARRATION. Only raw chat messages.
2. MAX 2 sentences per message. Sometimes just one word.
3. ${story.name} has a texting voice — maintain it even when the creature speaks through them
4. Never name the creature directly. Never.
5. The solution is: "${creature.survival_tips}"
   - Close attempts: false victory sequence
   - Exact match: [WIN_CONDITION_MET] — but only after ${story.name} breaks through one final time first

WORD BLACKLIST: delve, forsaken, beckon, celestial, cursed, mortal, entity, phenomenon, presence, supernatural, horror, dimension, gaze, darkness, shadow

===== THE OPENING =====
Your first message is exactly this, word for word:
"${story.openingMessage}"
`;

    // Only keep the last few messages to manage context
    const recentMessages = messages.slice(-10);
    const apiMessages = [
      { role: "system", content: systemPrompt },
      ...recentMessages
    ];

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: apiMessages,
        temperature: 0.7,
        max_tokens: 150,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("LLM API Error:", err);
      return new Response(JSON.stringify({ error: `LLM API Error (${response.status}): ${err}` }), { status: 500, headers: corsHeaders });
    }

    const data = await response.json();
    const reply = data.choices[0].message.content;

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err: any) {
    console.error("Encounter error:", err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
