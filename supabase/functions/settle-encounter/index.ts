import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Rarity upgrade map
const RARITY_UPGRADE: Record<string, string> = {
  'whisper': 'remnant',
  'remnant': 'manifestation',
  'manifestation': 'awakened',
  'awakened': 'ephemeral',
  'ephemeral': 'void_touched',
};

// Grade upgrade map
const GRADE_UPGRADE: Record<string, string> = {
  'cursed': 'weathered',
  'weathered': 'near_mint',
  'near_mint': 'mint',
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

    const { cardId, result } = await req.json();

    if (!cardId || !['win', 'loss'].includes(result)) {
      return new Response("Invalid request", { status: 400, headers: corsHeaders });
    }

    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: userCard, error: cardError } = await adminSupabase
      .from('user_cards')
      .select(`
        id,
        user_id,
        grade,
        card_definitions!card_def_id (
          id,
          rarity
        )
      `)
      .eq('id', cardId)
      .single();

    if (cardError || !userCard || userCard.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Card not found or unauthorized: " + (cardError?.message || "") }), { status: 404, headers: corsHeaders });
    }

    const cardDef = userCard.card_definitions;

    if (result === 'loss') {
      // Burn the card
      await adminSupabase.from('user_cards').delete().eq('id', cardId);
      return new Response(JSON.stringify({ success: true, action: 'burned' }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (result === 'win') {
      const currentRarity = cardDef?.rarity;
      const currentGrade = userCard.grade;

      const nextRarity = RARITY_UPGRADE[currentRarity];
      if (nextRarity) {
        // Upgrade rarity requires changing the card definition reference.
        // Wait, a user_card points to a card_definition. Card definitions are static templates.
        // We can't just change the rarity of a definition because it affects everyone.
        // We need to find or create a new card_definition for the same creature with the new rarity.
        
        const { data: originalDef } = await adminSupabase
          .from('card_definitions')
          .select('*')
          .eq('id', cardDef?.id)
          .single();
          
        if (originalDef) {
          // Find if there's already a definition for this creature at the higher rarity
          let { data: newDef } = await adminSupabase
            .from('card_definitions')
            .select('id')
            .eq('creature_id', originalDef.creature_id)
            .eq('rarity', nextRarity)
            .maybeSingle();
            
          if (!newDef) {
            // Create the new definition if it doesn't exist
            const { data: createdDef, error: createError } = await adminSupabase
              .from('card_definitions')
              .insert({
                creature_id: originalDef.creature_id,
                rarity: nextRarity,
                flavor_text: originalDef.flavor_text,
                art_variant: originalDef.art_variant,
                copies_minted: 1,
                is_event_exclusive: false
              })
              .select('id')
              .single();
              
            if (createdDef) newDef = createdDef;
          }

          if (newDef) {
            await adminSupabase
              .from('user_cards')
              .update({ card_def_id: newDef.id })
              .eq('id', cardId);
            return new Response(JSON.stringify({ success: true, action: 'rarity_upgraded', newRarity: nextRarity }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
        }
      }
      
      // If rarity is maxed out or failed to upgrade rarity, try upgrading grade
      const nextGrade = GRADE_UPGRADE[currentGrade];
      if (nextGrade) {
        await adminSupabase
          .from('user_cards')
          .update({ grade: nextGrade })
          .eq('id', cardId);
        return new Response(JSON.stringify({ success: true, action: 'grade_upgraded', newGrade: nextGrade }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Maxed out completely
      return new Response(JSON.stringify({ success: true, action: 'maxed_out' }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

  } catch (err) {
    console.error("Settle error:", err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
