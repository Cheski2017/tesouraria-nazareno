-- Juntar categorias não muda saldo, então pode alcançar meses fechados. Só vale na transação que ligar app.juntando.
CREATE OR REPLACE FUNCTION impedir_mes_fechado() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ultimo date;
BEGIN
  IF TG_OP = 'UPDATE' AND current_setting('app.juntando', true) = '1'
    AND (OLD.data, OLD.tipo, OLD.conta_id, OLD.valor) = (NEW.data, NEW.tipo, NEW.conta_id, NEW.valor)
    AND OLD.conta_destino_id IS NOT DISTINCT FROM NEW.conta_destino_id THEN
    RETURN NEW;
  END IF;
  SELECT max(mes) INTO ultimo FROM fechamentos;
  IF ultimo IS NOT NULL AND (
    (TG_OP <> 'INSERT' AND OLD.data < ultimo + interval '1 month') OR
    (TG_OP <> 'DELETE' AND NEW.data < ultimo + interval '1 month')
  ) THEN
    RAISE EXCEPTION 'Mês fechado' USING ERRCODE = 'MF001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
