-- ─── Marketplace Purchase Function ─────────────────────────────────────────────
-- Run this migration in the Supabase SQL editor.
-- Atomically handles marketplace purchases to prevent coin deduction without card transfer.

create or replace function public.purchase_marketplace_card(
  p_listing_id uuid
)
returns void
language plpgsql
security definer
as $$
declare
  v_buyer_id      uuid := auth.uid();
  v_listing       public.market_listings%rowtype;
  v_card          public.user_cards%rowtype;
  v_buyer_balance integer;
begin
  -- Must be authenticated
  if v_buyer_id is null then
    raise exception 'Not authenticated.';
  end if;

  -- Lock the listing row for this transaction
  select * into v_listing
  from public.market_listings
  where id = p_listing_id
  for update;

  -- Guards
  if not found then
    raise exception 'Listing not found.';
  end if;

  if v_listing.status <> 'active' then
    raise exception 'Listing is not active.';
  end if;

  if v_listing.seller_id = v_buyer_id then
    raise exception 'Cannot purchase your own listing.';
  end if;

  -- Lock the card row for this transaction
  select * into v_card
  from public.user_cards
  where id = v_listing.user_card_id
  for update;

  if not found then
    raise exception 'Card not found.';
  end if;

  -- Check buyer balance
  select anima_balance into v_buyer_balance
  from public.users
  where id = v_buyer_id;

  if v_buyer_balance < v_listing.price_anima then
    raise exception 'Insufficient anima balance.';
  end if;

  -- Deduct from buyer
  update public.users
  set anima_balance = anima_balance - v_listing.price_anima
  where id = v_buyer_id;

  -- Transfer card to buyer
  update public.user_cards
  set
    user_id           = v_buyer_id,
    acquired_via      = 'market',
    is_listed_market  = false
  where id = v_listing.user_card_id;

  -- Mark listing as sold
  update public.market_listings
  set
    status    = 'sold',
    buyer_id  = v_buyer_id,
    sold_at   = now()
  where id = p_listing_id;

  -- Credit seller
  if v_listing.seller_id is not null then
    update public.users
    set anima_balance = anima_balance + v_listing.price_anima
    where id = v_listing.seller_id;
  end if;

  -- Record transaction in ledger
  insert into public.anima_ledger (user_id, amount, balance_after, reason, reference_id)
  values (
    v_buyer_id,
    -v_listing.price_anima,
    v_buyer_balance - v_listing.price_anima,
    'Marketplace purchase',
    p_listing_id
  );
end;
$$;

-- Allow authenticated users to call this function
grant execute on function public.purchase_marketplace_card(uuid) to authenticated;
