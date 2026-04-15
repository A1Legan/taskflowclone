import { schema } from './src/server/api/index';
import { person } from './src/server/api/index';
import { skin } from './src/server/api/index';
import { lake } from './src/server/api/index';

const result = schema.parse({
    name: `fghfgh`,
    price: 123,
    description: `rfghfgj`
});

const FIO = person.parse({
    name: `fghfgh`,
    lastname: `gdfh`,
    fatherstvo: `rfghfgj`
})

const weapon = skin.parse({
    name: `fghfgh`,
    price: 123,
    description: `rfghfgj`
})

const ozero = lake.parse({
    size: `hdgfjfgnfgn`,
    deep: 3456,
    other: `fghmdfgndgfhf`
})

console.log(result);
console.log(FIO);
console.log(weapon);
console.log(ozero);