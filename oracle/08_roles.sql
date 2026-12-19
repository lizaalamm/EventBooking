-- run as eventapp: adds the customer role
BEGIN
  FOR c IN (SELECT constraint_name FROM user_constraints WHERE table_name='ROLES' AND constraint_type='C' AND search_condition_vc LIKE '%admin%') LOOP
    EXECUTE IMMEDIATE 'ALTER TABLE roles DROP CONSTRAINT '||c.constraint_name;
  END LOOP;
END;
/
ALTER TABLE roles ADD CONSTRAINT ck_role_name CHECK(role_name IN('admin','staff','customer'));
INSERT INTO roles VALUES(3,'customer');
COMMIT;
SELECT * FROM roles;
