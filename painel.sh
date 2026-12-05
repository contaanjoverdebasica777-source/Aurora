#!/bin/bash
clear
echo "=== PAINEL AURORA ==="
echo "1 - Atualizar (enviar pro GitHub)"
echo "2 - Adicionar ADM"
echo "3 - Remover ADM"
echo "4 - Ver ADMs"
echo "5 - Ver status"
echo "0 - Sair"
echo "====================="
read -p "Escolhe: " op

if [ "$op" = "1" ]; then
  git add .
  git commit -m "atualizacao painel"
  git push origin main
  echo "Atualizado!"
elif [ "$op" = "2" ]; then
  read -p "Nome do novo ADM: " nome
  echo "$nome" >> adms.txt
  echo "$nome adicionado!"
  git add .
  git commit -m "add adm $nome"
  git push origin main
elif [ "$op" = "3" ]; then
  read -p "Nome pra remover: " nome
  sed -i "/$nome/d" adms.txt
  echo "$nome removido!"
  git add .
  git commit -m "remove adm $nome"
  git push origin main
elif [ "$op" = "4" ]; then
  echo "--- ADMs ---"
  cat adms.txt
elif [ "$op" = "5" ]; then
  git status
fi
