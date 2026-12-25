-- Register a Kraken market without reactivating a deliberately disabled asset.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
do $$
declare
    sol_id bigint;
    kraken_id bigint;
begin
    select id into strict kraken_id from providers
    where code = 'kraken' and not is_synthetic;

    insert into assets (symbol, name, asset_class)
    values ('SOL-USD', 'Solana', 'crypto')
    on conflict (symbol) do nothing;

    select id into strict sol_id from assets
    where symbol = 'SOL-USD' and asset_class = 'crypto' and name = 'Solana';

    insert into asset_provider_mappings (asset_id, provider_id, provider_pair)
    values (sol_id, kraken_id, 'SOLUSD')
    on conflict (provider_id, provider_pair) do nothing;

    if exists (
        select 1 from asset_provider_mappings
        where provider_id = kraken_id and
            ((provider_pair = 'SOLUSD') <> (asset_id = sol_id))
    ) then
        raise exception 'Conflicting Kraken SOLUSD mapping';
    end if;
end $$;
commit;
