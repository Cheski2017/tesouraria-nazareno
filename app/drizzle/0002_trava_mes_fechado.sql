-- Mês fechado trava ele e os anteriores, senão o saldo do fechamento deixaria de bater.
CREATE FUNCTION impedir_mes_fechado() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ultimo date;
BEGIN
  SELECT max(mes) INTO ultimo FROM fechamentos;
  IF ultimo IS NOT NULL AND (
    (TG_OP <> 'INSERT' AND OLD.data < ultimo + interval '1 month') OR
    (TG_OP <> 'DELETE' AND NEW.data < ultimo + interval '1 month')
  ) THEN
    RAISE EXCEPTION 'Mês fechado' USING ERRCODE = 'MF001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
--> statement-breakpoint
CREATE TRIGGER lancamentos_mes_fechado BEFORE INSERT OR UPDATE OR DELETE ON lancamentos
FOR EACH ROW EXECUTE FUNCTION impedir_mes_fechado();
