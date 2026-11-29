-- ─── Mint Card Function ─────────────────────────────────────────────────────
-- Atomically assigns a serial number and creates a user card.
-- This prevents race conditions where multiple cards get the same serial number.

create or replace function public.mint_card(
  p_user_id uuid,
  p_card_def_id uuid,
  p_acquired_via text,
  p_grade text default 'near_mint'
)
returns json
language plpgsql
security definer
as $$
declare
  v_def public.card_definitions%rowtype;
  v_new_serial integer;
  v_new_card public.user_cards%rowtype;
begin
  -- Must be authenticated
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  -- Lock the card definition row for this transaction
  select * into v_def
  from public.card_definitions
  where id = p_card_def_id
  for update;

  if not found then
    raise exception 'Card definition not found.';
  end if;

  -- Check edition size limit
  if v_def.edition_size is not null and v_def.copies_minted >= v_def.edition_size then
    raise exception 'Edition size limit reached.';
  end if;

  -- Increment serial number atomically
  v_new_serial := v_def.copies_minted + 1;

  -- Update copies_minted
  update public.card_definitions
  set copies_minted = v_new_serial
  where id = p_card_def_id;

  -- Insert the new user card
  insert into public.user_cards (
    user_id,
    card_def_id,
    serial_number,
    acquired_via,
    grade,
    is_listed_market,
    is_listed_auction,
    is_locked
  )
  values (
    p_user_id,
    p_card_def_id,
    v_new_serial,
    p_acquired_via,
    p_grade,
    false,
    false,
    false
  )
  returning * into v_new_card;

  -- Return the new card with updated copies_minted
  return json_build_object(
    'card', v_new_card,
    'copies_minted', v_new_serial
  );
end;
$$;

-- Allow authenticated users to call this function
grant execute on function public.mint_card(uuid, uuid, text, text) to authenticated;
