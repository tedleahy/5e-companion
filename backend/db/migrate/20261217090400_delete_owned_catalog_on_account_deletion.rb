class DeleteOwnedCatalogOnAccountDeletion < ActiveRecord::Migration[8.1]
  def up
    # Delete whole hierarchies from the leaves up before the owner FK removes the source.
    # Each table is deleted in one statement so self-referencing rows can go together.
    execute <<~SQL
      CREATE FUNCTION delete_owned_catalog_on_account_deletion() RETURNS trigger
      LANGUAGE plpgsql
      AS $function$
      DECLARE
        homebrew_id bigint;
      BEGIN
        SELECT id INTO homebrew_id FROM content_sources
        WHERE owner_user_id = OLD.id AND source_type = 'homebrew'
        FOR UPDATE;

        IF FOUND THEN
          DELETE FROM features WHERE content_source_id = homebrew_id;
          DELETE FROM subclasses WHERE content_source_id = homebrew_id;
          DELETE FROM classes WHERE content_source_id = homebrew_id;
          DELETE FROM traits WHERE content_source_id = homebrew_id;
          DELETE FROM subraces WHERE content_source_id = homebrew_id;
          DELETE FROM races WHERE content_source_id = homebrew_id;
          DELETE FROM spells WHERE content_source_id = homebrew_id;
          DELETE FROM proficiencies WHERE content_source_id = homebrew_id;
          DELETE FROM languages WHERE content_source_id = homebrew_id;
          DELETE FROM equipment WHERE content_source_id = homebrew_id;
          DELETE FROM equipment_categories WHERE content_source_id = homebrew_id;
        END IF;

        RETURN OLD;
      END;
      $function$;

      CREATE TRIGGER delete_owned_catalog_before_account
      BEFORE DELETE ON users
      FOR EACH ROW EXECUTE FUNCTION delete_owned_catalog_on_account_deletion();
    SQL
  end

  def down
    execute 'DROP TRIGGER delete_owned_catalog_before_account ON users'
    execute 'DROP FUNCTION delete_owned_catalog_on_account_deletion()'
  end
end
