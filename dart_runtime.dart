import 'dart:convert';

//importar com endereço absoluto quando o pacote vier de uma pasta no computador
// import '/home/danilo/ws/azure/smart-force-pocs/poc_dart_runtime/src/dart-services/main.dart';

//importar com endereço relativo quando o pacote for publicado
import '../../../../../mapDartServices.dart';

void main(List<String> args) {
    final providersPath = args[0];
    final providerName = args[1];
    final providerFunction = args[2];
    final event = jsonDecode(args[3]);
    var ret = mapServices('$providerName-$providerFunction', event);
    print(jsonEncode(ret));
}
